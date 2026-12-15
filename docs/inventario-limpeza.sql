-- Simulação de inventário. Não identifica por si só quais linhas são de teste.
begin read only;
select source,count(*) as linhas,count(*) filter(where data ? 'PRD') as com_campo_prd
from public.sp_espelho group by source order by source;
select count(*) as snapshots,min(data_referencia) as primeiro,max(data_referencia) as ultimo from public.sp_kpi_diario;
select perfil,ativo,count(*) from public.sp_usuarios group by perfil,ativo order by perfil,ativo;
rollback;
