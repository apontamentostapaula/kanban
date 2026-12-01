begin;
create table public.sp_kpi_diario (
  data_referencia date not null,
  operacao_id text not null,
  carteira_ativa integer not null,
  wip integer not null,
  em_execucao integer not null,
  pausados integer not null,
  atrasados integer not null,
  concluidos integer not null,
  tempo_producao_min numeric,
  tempo_retrabalho_min numeric,
  capturado_em timestamptz not null default now(),
  primary key(data_referencia,operacao_id)
);
alter table public.sp_kpi_diario enable row level security;
revoke all on public.sp_kpi_diario from public,anon,authenticated;
grant select on public.sp_kpi_diario to authenticated;
grant select,insert on public.sp_kpi_diario to service_role;
create policy sp_kpi_gestao on public.sp_kpi_diario for select to authenticated
  using (exists (select 1 from public.sp_usuarios where user_id=(select auth.uid()) and ativo and perfil<>'TV'));

create function public.sp_registrar_kpi()
returns integer language plpgsql security invoker set search_path='' as $$
declare dia date := (now() at time zone 'America/Sao_Paulo')::date;
declare total integer;
begin
  with sofas as (
    select id, left(data->>'DATA_ENTREGA',10) as prazo
    from public.sp_espelho where source='SOFAS'
      and lower(data->>'ATIVO') in ('true','sim','1')
  ), controles as (
    select serial, data->>'OPERACAO' as operacao, data->>'SITUACAO' as situacao,
      left(data->>'DATA_HORA_CONCLUSAO',10) as data_conclusao,
      case when jsonb_typeof(data->'TEMPO_PRODUCAO_MIN')='number' then (data->>'TEMPO_PRODUCAO_MIN')::numeric end as tempo_producao,
      case when jsonb_typeof(data->'TEMPO_RETRABALHO_MIN')='number' then (data->>'TEMPO_RETRABALHO_MIN')::numeric end as tempo_retrabalho
    from public.sp_espelho where source='CONTROLE_OPERACOES'
  ), operacoes as (
    select id as operacao from public.sp_espelho where source='OPERACOES'
    union select operacao from controles where nullif(operacao,'') is not null
  )
  insert into public.sp_kpi_diario
    (data_referencia,operacao_id,carteira_ativa,wip,em_execucao,pausados,atrasados,concluidos,tempo_producao_min,tempo_retrabalho_min)
  select dia, op.operacao,
    count(distinct s.id),
    count(distinct s.id) filter(where c.situacao in ('EM_EXECUCAO','PAUSADO','PARCIAL','PENDENTE')),
    count(distinct s.id) filter(where c.situacao='EM_EXECUCAO'),
    count(distinct s.id) filter(where c.situacao='PAUSADO'),
    count(distinct s.id) filter(where s.prazo ~ '^\d{4}-\d{2}-\d{2}$' and s.prazo < dia::text),
    count(distinct c.serial) filter(where c.situacao='CONCLUIDO' and c.data_conclusao=dia::text),
    sum(c.tempo_producao),sum(c.tempo_retrabalho)
  from operacoes op
  left join controles c on c.operacao=op.operacao
  left join sofas s on s.id=c.serial
  group by op.operacao
  union all
  select dia,'',
    count(distinct s.id),
    count(distinct s.id) filter(where c.situacao in ('EM_EXECUCAO','PAUSADO','PARCIAL','PENDENTE')),
    count(distinct s.id) filter(where c.situacao='EM_EXECUCAO'),
    count(distinct s.id) filter(where c.situacao='PAUSADO'),
    count(distinct s.id) filter(where s.prazo ~ '^\d{4}-\d{2}-\d{2}$' and s.prazo < dia::text),
    count(distinct c.serial) filter(where c.situacao='CONCLUIDO' and c.data_conclusao=dia::text),
    sum(c.tempo_producao),sum(c.tempo_retrabalho)
  from sofas s full join controles c on c.serial=s.id
  on conflict(data_referencia,operacao_id) do nothing;
  get diagnostics total=row_count;
  return total;
end;
$$;
revoke all on function public.sp_registrar_kpi() from public,anon,authenticated;
grant execute on function public.sp_registrar_kpi() to service_role;
commit;
