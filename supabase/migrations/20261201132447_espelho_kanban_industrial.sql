-- Promote to a migration using the Supabase CLI after local review.
begin;
create table public.sp_usuarios (
  user_id uuid primary key references auth.users(id) on delete cascade,
  perfil text not null check (perfil in ('ADMIN','GESTOR','LEITOR','TV')),
  ativo boolean not null default true
);
alter table public.sp_usuarios enable row level security;
revoke all on public.sp_usuarios from public, anon, authenticated;
grant select on public.sp_usuarios to authenticated;
create policy sp_le_proprio_perfil on public.sp_usuarios for select to authenticated
  using (user_id = (select auth.uid()) and ativo);

create table public.sp_preferencias_usuario (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}' check (jsonb_typeof(settings)='object' and octet_length(settings::text)<=24576)
);
alter table public.sp_preferencias_usuario enable row level security;
revoke all on public.sp_preferencias_usuario from public,anon,authenticated;
grant select,insert,update,delete on public.sp_preferencias_usuario to authenticated;
create policy sp_preferencias_proprias on public.sp_preferencias_usuario for all to authenticated
  using (user_id=(select auth.uid()) and exists(select 1 from public.sp_usuarios where user_id=(select auth.uid()) and ativo))
  with check (user_id=(select auth.uid()) and exists(select 1 from public.sp_usuarios where user_id=(select auth.uid()) and ativo));

create table public.sp_espelho (
  source text not null check (source in ('SOFAS','CONTROLE_OPERACOES','APONTAMENTOS','TERMINAL_APONTAMENTO','OPERACOES','OPERADORES','SETORES','MOTIVOS','TURNOS','CAD_TURNOS','TURNOS_INTERVALOS','CALENDARIO_EXCECOES')),
  id text not null check (length(id) between 1 and 240),
  serial text generated always as (data ->> 'N_SERIE') stored,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  hash text not null check (hash ~ '^[a-f0-9]{64}$'),
  bucket integer not null check (bucket between 0 and 63),
  observed_at timestamptz not null,
  primary key (source,id)
);
create index sp_espelho_serial on public.sp_espelho (serial,source,id);
create index sp_espelho_manifesto on public.sp_espelho (source,bucket) include (id,hash);
alter table public.sp_espelho enable row level security;
revoke all on public.sp_espelho from public, anon, authenticated;
grant select, insert, update on public.sp_espelho to service_role;

create table public.sp_revisao_dados (
  id smallint primary key check (id=1),
  revisao bigint not null default 0,
  revisao_sofas bigint not null default 0,
  revisao_operacoes bigint not null default 0,
  revisao_apontamentos bigint not null default 0,
  revisao_cadastros bigint not null default 0,
  alterado_em timestamptz
);
insert into public.sp_revisao_dados(id) values (1);
alter table public.sp_revisao_dados enable row level security;
revoke all on public.sp_revisao_dados from public,anon,authenticated;
grant select on public.sp_revisao_dados to authenticated;
grant select,update on public.sp_revisao_dados to service_role;
create policy sp_revisao_usuarios on public.sp_revisao_dados for select to authenticated
  using (exists (select 1 from public.sp_usuarios where user_id=(select auth.uid()) and ativo));

-- The view owner can read the private mirror. All returned rows are gated explicitly.
create view public.sp_leitura with (security_barrier=true) as
select s.source,s.id,s.serial,
  case when u.perfil='TV' then case s.source
    when 'SOFAS' then jsonb_build_object('N_SERIE',s.serial,'ATIVO',s.data->'ATIVO','MODELO',s.data->'MODELO','DATA_ENTREGA',s.data->'DATA_ENTREGA','STATUS_ORIGEM',s.data->'STATUS_ORIGEM')
    when 'CONTROLE_OPERACOES' then jsonb_build_object('N_SERIE',s.serial,'OPERACAO',s.data->'OPERACAO','SITUACAO',s.data->'SITUACAO','TIPO_PROCESSO',s.data->'TIPO_PROCESSO','DATA_HORA_ULTIMA_ACAO',s.data->'DATA_HORA_ULTIMA_ACAO')
    when 'OPERACOES' then jsonb_build_object('OPERACAO',s.data->'OPERACAO','SETOR',s.data->'SETOR','ATIVO',s.data->'ATIVO','SEQUENCIA',s.data->'SEQUENCIA')
    when 'SETORES' then jsonb_build_object('SETOR',s.data->'SETOR') end
  else s.data - 'QR_CODE' - 'MATRICULA' end as data
from public.sp_espelho s
join public.sp_usuarios u on u.user_id=(select auth.uid()) and u.ativo
where u.perfil<>'TV' or s.source in ('SOFAS','CONTROLE_OPERACOES','OPERACOES','SETORES');
revoke all on public.sp_leitura from public, anon, authenticated;
grant select on public.sp_leitura to authenticated;

create function public.sp_receber_lote(entrada jsonb, origem text, observado timestamptz)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
  insert into public.sp_espelho as atual (source,id,data,hash,bucket,observed_at)
  select origem,r.id,r.data,r.hash,r.bucket,observado
    from jsonb_to_recordset(entrada) as r(id text,data jsonb,hash text,bucket integer)
  on conflict(source,id) do update
    set data=excluded.data,hash=excluded.hash,bucket=excluded.bucket,observed_at=excluded.observed_at
    where atual.observed_at < excluded.observed_at and atual.hash<>excluded.hash;
  get diagnostics n=row_count;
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
revoke all on function public.sp_receber_lote(jsonb,text,timestamptz) from public,anon,authenticated;
grant execute on function public.sp_receber_lote(jsonb,text,timestamptz) to service_role;
alter publication supabase_realtime add table public.sp_revisao_dados;
commit;
