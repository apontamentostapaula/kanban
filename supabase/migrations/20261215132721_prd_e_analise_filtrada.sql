begin;
create schema if not exists kanban_private;
revoke all on schema kanban_private from public, anon, authenticated;
create view kanban_private.leitura_autorizada with (security_barrier=true) as
select s.source,s.id,s.serial,
  case when u.perfil='TV' then case s.source
    when 'SOFAS' then jsonb_build_object('N_SERIE',s.serial,'ATIVO',s.data->'ATIVO','MODELO',s.data->'MODELO','PRD',s.data->'PRD','DATA_ENTREGA',s.data->'DATA_ENTREGA','STATUS_ORIGEM',s.data->'STATUS_ORIGEM')
    when 'CONTROLE_OPERACOES' then jsonb_build_object('N_SERIE',s.serial,'OPERACAO',s.data->'OPERACAO','SITUACAO',s.data->'SITUACAO','TIPO_PROCESSO',s.data->'TIPO_PROCESSO','DATA_HORA_ULTIMA_ACAO',s.data->'DATA_HORA_ULTIMA_ACAO')
    when 'OPERACOES' then jsonb_build_object('OPERACAO',s.data->'OPERACAO','SETOR',s.data->'SETOR','ATIVO',s.data->'ATIVO','SEQUENCIA',s.data->'SEQUENCIA')
    when 'SETORES' then jsonb_build_object('SETOR',s.data->'SETOR') end
  else s.data - 'QR_CODE' - 'MATRICULA' end as data
from public.sp_espelho s
join public.sp_usuarios u on u.user_id=(select auth.uid()) and u.ativo
where u.perfil<>'TV' or s.source in ('SOFAS','CONTROLE_OPERACOES','OPERACOES','SETORES');

revoke all on kanban_private.leitura_autorizada from public, anon, authenticated;
grant select on kanban_private.leitura_autorizada to authenticated;

create or replace view public.sp_leitura with (security_invoker=true, security_barrier=true) as
select source,id,serial,data from kanban_private.leitura_autorizada;

create or replace function public.sp_receber_lote(entrada jsonb, origem text, observado timestamptz)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
  if origem='SOFAS' and exists (
    select 1 from jsonb_array_elements(entrada) as item
    where item->'data' ? 'PRD' and jsonb_typeof(item->'data'->'PRD') not in ('null','string')
  ) then raise exception 'PRD must be text or null'; end if;
  insert into public.sp_espelho as atual (source,id,data,hash,bucket,observed_at)
  select origem,r.id,r.data,r.hash,r.bucket,observado
    from jsonb_to_recordset(entrada) as r(id text,data jsonb,hash text,bucket integer)
  on conflict(source,id) do update
    set data=case when origem='SOFAS' and atual.data ? 'PRD' and not (excluded.data ? 'PRD')
                 then excluded.data || jsonb_build_object('PRD',atual.data->'PRD') else excluded.data end,hash=excluded.hash,bucket=excluded.bucket,observed_at=excluded.observed_at
    where atual.observed_at < excluded.observed_at and atual.hash<>excluded.hash;
  get diagnostics n=row_count;
  update public.sp_espelho as atual set observed_at=observado
  from jsonb_to_recordset(entrada) as r(id text,hash text)
  where atual.source=origem and atual.id=r.id and atual.hash=r.hash and atual.observed_at<observado;
  if n>0 then
    update public.sp_revisao_dados set revisao=revisao+1,alterado_em=now(),
      revisao_sofas=revisao_sofas+(origem='SOFAS')::integer,
      revisao_operacoes=revisao_operacoes+(origem='CONTROLE_OPERACOES')::integer,
      revisao_apontamentos=revisao_apontamentos+(origem in ('APONTAMENTOS','TERMINAL_APONTAMENTO'))::integer,
      revisao_cadastros=revisao_cadastros+(origem not in ('SOFAS','CONTROLE_OPERACOES','APONTAMENTOS','TERMINAL_APONTAMENTO'))::integer
    where id=1;
  end if;
  return n;
end;
$$;

create function public.sp_analise_sessoes(series text[])
returns table(tipo text,motivo text,total bigint,media numeric)
language sql stable security invoker set search_path='' as $$
  with sessoes as materialized (
    select data from public.sp_leitura where source='APONTAMENTOS' and serial=any(series)
  ), tempos as (
    select case when data->>'TEMPO_LIQUIDO_MIN' ~ '^[0-9]+([.][0-9]+)?$'
      then (data->>'TEMPO_LIQUIDO_MIN')::numeric end as minutos
    from sessoes where upper(data->>'TIPO_APONTAMENTO')='PRODUCAO' and upper(data->>'STATUS_SESSAO')='ENCERRADA'
  )
  select 'tempo',null::text,count(minutos),avg(minutos) from tempos
  union all
  select 'pausa',data->>'MOTIVO',count(*),null::numeric from sessoes
  where upper(data->>'TIPO_ENCERRAMENTO')='PAUSA_MANUAL' and nullif(data->>'MOTIVO','') is not null group by data->>'MOTIVO'
  union all
  select 'retrabalho',data->>'MOTIVO',count(*),null::numeric from sessoes
  where upper(data->>'TIPO_APONTAMENTO')='RETRABALHO' and nullif(data->>'MOTIVO','') is not null group by data->>'MOTIVO'
$$;
revoke all on function public.sp_analise_sessoes(text[]) from public, anon, authenticated;
grant execute on function public.sp_analise_sessoes(text[]) to authenticated;
commit;
