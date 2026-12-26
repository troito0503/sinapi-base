# Base SINAPI (formato Excel) — Engenharia Criativa

Hospeda o arquivo **`sinapi.xlsx`** (workbook combinado nacional `SINAPI_Referência` da Caixa,
todas as UFs). O Radar de Obra lê este arquivo na rotina diária da Base de Custos e no botão
"Verificar e atualizar agora"; se ele estiver atrasado em relação à Caixa, o Radar baixa direto
da Caixa.

**Atualização automática:** uma rotina agendada fora do GitHub roda nos dias 15 a 20 de cada mês,
às 09:00 de Brasília. Ela consulta a listagem oficial da Caixa, baixa o pacote SINAPI mais recente
no formato Excel, extrai o `SINAPI_Referência_AAAA_MM.xlsx` e o grava aqui como `sinapi.xlsx`
(mesmo nome → o link não muda). Só há commit quando o arquivo muda. A data-base é lida de dentro
do arquivo.

A rotina do GitHub Actions ([`.github/workflows/sync-sinapi.yml`](.github/workflows/sync-sinapi.yml))
está desativada: a Caixa bloqueia as consultas vindas dos servidores do GitHub (teste de 26/12/2026).
