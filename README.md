# EcoDrive — Consumo de Empilhadeiras

App independente (não faz parte do SKAP) para acompanhar a média de consumo
(kWh/h) das empilhadeiras elétricas do CDD Presidente Prudente e reconhecer o
"Eco Driver do Mês".

## Aviso importante sobre o caminho da pasta (Windows)

Esse caminho tem acentos e é muito longo (`...\Gestão de Frota\...\combustível\
Média de consumo\EcoDrive - Consumo Empilhadeiras\ecodrive-app`). Dois
problemas conhecidos do Windows aparecem por causa disso:

1. **`npx prisma migrate dev` não funciona aqui** — o Node não consegue
   chamar o binário do Prisma nesse caminho. Use `npm run bootstrap-db` no
   lugar (veja o passo 4 abaixo).
2. **`npm run dev` / `npm run build` só funcionam através de um drive virtual
   curto**, porque o Turbopack esbarra no limite de caminho do Windows
   (MAX_PATH) ao gerar os arquivos em `.next`. Antes de rodar `npm run dev`
   ou `npm run build`, crie o drive `X:` uma vez por sessão do Windows
   (não precisa admin, mas não sobrevive a reiniciar o PC):
   ```powershell
   subst X: "C:\Users\renato.pimentel\OneDrive - Imediato Nexway\Documentos\CDD Presidente Prudente\FROTA\DPO\Bloco 3 - Gestão de Frota\3.3 - Consumo de combustível\Média de consumo\EcoDrive - Consumo Empilhadeiras\ecodrive-app"
   ```
   Depois disso, rode os comandos com `npm --prefix X:\ run dev` (ou `cd X:\`
   e rode normalmente). Se reiniciar o Windows, repita o `subst`.

## Como rodar pela primeira vez

1. Instale o [Node.js](https://nodejs.org) (versão 18 ou mais recente).
2. Instale as dependências:
   ```bash
   npm install
   ```
3. O arquivo `.env` já vem com valores padrão para uso local. Antes de colocar em
   produção, troque `SESSION_SECRET` por uma string longa e aleatória (ex: gerada
   com `openssl rand -base64 32`).
4. Crie o banco de dados local:
   ```bash
   npm run bootstrap-db
   ```
   (Não use `npx prisma migrate dev` neste projeto — o caminho da pasta tem
   acentos e o Node não consegue chamar o binário do Prisma nesse caso no
   Windows. O `bootstrap-db` aplica o mesmo SQL da migration sem depender
   desse binário. Veja o comentário no topo de `scripts/bootstrap-db.ts`.)
5. Importe os colaboradores (lê `Cadastro de Colaboradores.xlsx` na pasta
   configurada em `CADASTRO_SOURCE_DIR` no `.env`):
   ```bash
   npm run import:employees
   ```
6. Importe as leituras dos medidores (lê `Consumo Armazém(1-32).xlsx` na pasta
   configurada em `READINGS_SOURCE_DIR`, por padrão a pasta acima desta, onde o
   arquivo já fica):
   ```bash
   npm run import:readings
   ```
7. (Opcional) Gere uma base histórica simulada para os meses anteriores à
   instalação real dos medidores (16/04 a 19/07/2026):
   ```bash
   npm run simulate:history
   ```
8. Suba o servidor:
   ```bash
   npm run dev
   ```
   Acesse http://localhost:3000.

## Login de teste

A senha de cada colaborador é o primeiro nome em minúsculo (sem acento) + `123`.
Exemplo: "Julio Cesar..." → `julio123`.

- **Operador de Empilhadeira**: vê só a própria média mensal e posição no ranking.
- **Cargo com "Supervisor"/"Gerente"/"Coordenador", ou a liderança direta de um
  operador**: vê o ranking completo da frota.

## Atualizar dados

Sempre que houver novas leituras na planilha `Consumo Armazém`, rode
`npm run import:readings` de novo (é seguro repetir — usa o `ID` da planilha para
não duplicar). Para atualizar o cadastro de colaboradores, rode
`npm run import:employees`.

## Notas importantes

- O banco (`data/ecodrive.db`) contém CPFs e dados pessoais — nunca commitar no
  git (já está no `.gitignore`).
- Este projeto é independente do `skap-app` — mesmo colaborador tem contas
  separadas nos dois sistemas (mesma matrícula e padrão de senha, mas login
  tecnicamente distinto).
