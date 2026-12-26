// Sincronização mensal da base SINAPI rodando no GitHub Actions (porta do sync-sinapi.mjs da
// máquina local). Consulta a listagem da Caixa ("SINAPI - Relatórios mensais"), baixa o pacote
// formato-xlsx mais recente e grava o .xlsx de composições em ./sinapi.xlsx. O commit e o push
// ficam no workflow (só quando o arquivo muda). Rótulo do pacote em .tmp/label.
//
// A listagem (_api do SharePoint) exige o cookie emitido pela página de downloads (desafio da WAF):
// o fetch do Node entra em loop de redirecionamento, o curl passa — por isso curl nessa chamada.
import { execFileSync } from "node:child_process"
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const TMP = ".tmp"
const LISTING =
  "https://www.caixa.gov.br/_api/web/lists/getbytitle('Downloads')/Items" +
  "?$select=Title,Modified,File_x0020_Type,FileLeafRef,EncodedAbsUrl,Categoria/ID" +
  "&$expand=Categoria" +
  "&$filter=Categoria/ID%20eq%20888%20and%20FSObjType%20eq%200%20and%20OData__ModerationStatus%20eq%200" +
  "&$top=5000&$orderby=Modified%20desc"
const UA = "Mozilla/5.0 (compatible; EngenhariaCriativa-SinapiSync/1.0)"
const NULL_DEV = process.platform === "win32" ? "NUL" : "/dev/null"

function curl(args, opts = {}) {
  return execFileSync("curl", args, { encoding: opts.binary ? undefined : "utf-8", maxBuffer: 200 * 1024 * 1024 })
}

function pickCompositionXlsx(dir) {
  const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.xlsx$/i.test(f))
  const score = (n) => {
    const s = n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    let v = 0
    if (s.includes("composic")) v += 3
    if (s.includes("sintetic")) v += 2
    if (s.includes("referenc")) v += 4
    if (s.includes("analitic")) v -= 3
    if (s.includes("insumo")) v -= 2
    if (s.includes("mao_de_obra") || s.includes("mao de obra")) v -= 4
    if (s.includes("manuten")) v -= 4
    if (s.includes("famil") || s.includes("coefic")) v -= 4
    return v
  }
  return files.sort((a, b) => score(b) - score(a))[0] ?? null
}

if (existsSync(TMP)) rmSync(TMP, { recursive: true, force: true })
mkdirSync(TMP, { recursive: true })
const jar = join(TMP, "cookies.txt")
curl(["-s", "-c", jar, "-A", UA, "-o", NULL_DEV, "--max-time", "30", "https://www.caixa.gov.br/site/Paginas/downloads.aspx"])
const body = curl(["-sL", "-b", jar, "-c", jar, "-A", UA, "-H", "Accept: application/json;odata=verbose", "--max-time", "30", LISTING])
let items
try {
  items = JSON.parse(body)?.d?.results ?? []
} catch {
  throw new Error(`A listagem da Caixa não devolveu JSON (${body.length} bytes; início: ${JSON.stringify(body.slice(0, 120))}) — provável bloqueio da WAF a este IP.`)
}
const pkg = items.find((i) => /formato-xlsx.*\.zip$/i.test(i.FileLeafRef ?? ""))
if (!pkg) throw new Error("Nenhum pacote 'formato-xlsx' na listagem da Caixa")
console.log(`Pacote mais recente: ${pkg.FileLeafRef} (modificado em ${pkg.Modified})`)

const zip = join(TMP, "sinapi.zip")
curl(["-sL", "-A", UA, "--max-time", "300", "-o", zip, pkg.EncodedAbsUrl])
const head = execFileSync(process.execPath, ["-e", `const b=require("fs").readFileSync(${JSON.stringify(zip)});process.stdout.write(b.length+" "+b[0]+" "+b[1])`], { encoding: "utf-8" }).split(" ").map(Number)
if (head[0] < 1000 || head[1] !== 0x50 || head[2] !== 0x4b) throw new Error(`O download não parece um ZIP (${head[0]} bytes)`)
console.log(`Download: ${(head[0] / 1024 / 1024).toFixed(1)} MB`)

const out = join(TMP, "x")
mkdirSync(out)
execFileSync(process.platform === "win32" ? "python" : "python3", ["-m", "zipfile", "-e", zip, out])
const picked = pickCompositionXlsx(out)
if (!picked) throw new Error("Nenhum .xlsx dentro do pacote")
console.log(`Arquivo de composições: ${picked}`)
copyFileSync(join(out, picked), "sinapi.xlsx")
writeFileSync(join(TMP, "label"), pkg.FileLeafRef.replace(/\.zip$/i, ""))
