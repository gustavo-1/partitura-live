#!/usr/bin/env bash
# Roda uma vez, pelo dono do projeto, no Google Cloud Shell. Pode repetir sem problema.
#   github-publicar  só pela main: site e regras do banco
#   github-teste     por qualquer branch: links de teste, sem acesso ao banco nem às regras
set -euo pipefail

PROJETO=partitura-live-2jo
REPO_ID=1419217664 # gustavo-1/partitura-live; o número não muda se o nome do repositório mudar
PAPEL=publicarPeloGithub

export CLOUDSDK_CORE_PROJECT="$PROJETO" CLOUDSDK_CORE_DISABLE_PROMPTS=1

tenta() { # contas recém-criadas demoram alguns segundos para valer
  for espera in 5 10 20 30; do
    "$@" >/dev/null && return 0
    echo "  ainda não, tentando de novo em ${espera}s..."
    sleep "$espera"
  done
  "$@" >/dev/null
}

NUMERO="$(gcloud projects describe "$PROJETO" --format='value(projectNumber)')" || {
  echo "Sem acesso ao projeto $PROJETO. Entre com a conta Google dona do projeto e rode de novo."
  exit 1
}

echo "1/4 Ligando os serviços necessários"
gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com \
  cloudresourcemanager.googleapis.com serviceusage.googleapis.com firebaserules.googleapis.com

echo "2/4 Criando o papel que lê os dados do projeto"
gcloud iam roles describe "$PAPEL" --project="$PROJETO" >/dev/null 2>&1 ||
  gcloud iam roles create "$PAPEL" --project="$PROJETO" --title="Publicar pelo GitHub" \
    --permissions=firebase.projects.get --stage=GA >/dev/null

autoriza() { # CONTA POOL CONDIÇÃO PAPÉIS...
  local nome="$1" pool="$2" condicao="$3" conta papel comando
  shift 3
  conta="$nome@$PROJETO.iam.gserviceaccount.com"
  gcloud iam service-accounts describe "$conta" >/dev/null 2>&1 ||
    gcloud iam service-accounts create "$nome" --display-name="$nome"
  for papel in "$@"; do
    tenta gcloud projects add-iam-policy-binding "$PROJETO" \
      --member="serviceAccount:$conta" --role="$papel" --condition=None
  done
  gcloud iam workload-identity-pools describe "$pool" --location=global >/dev/null 2>&1 ||
    gcloud iam workload-identity-pools create "$pool" --location=global --display-name="$pool"
  comando=create-oidc
  if gcloud iam workload-identity-pools providers describe repositorio \
    --location=global --workload-identity-pool="$pool" >/dev/null 2>&1; then
    comando=update-oidc
  fi
  gcloud iam workload-identity-pools providers "$comando" repositorio \
    --location=global --workload-identity-pool="$pool" \
    --issuer-uri=https://token.actions.githubusercontent.com \
    --attribute-mapping=google.subject=assertion.sub,attribute.repository_id=assertion.repository_id \
    --attribute-condition="assertion.repository_id == '$REPO_ID' && $condicao"
  tenta gcloud iam service-accounts add-iam-policy-binding "$conta" \
    --role=roles/iam.workloadIdentityUser \
    --member="principalSet://iam.googleapis.com/projects/$NUMERO/locations/global/workloadIdentityPools/$pool/attribute.repository_id/$REPO_ID"
}

echo "3/4 Autorizando a publicação (só pela main)"
autoriza github-publicar github "assertion.ref == 'refs/heads/main'" \
  "projects/$PROJETO/roles/$PAPEL" roles/firebasehosting.admin roles/firebaserules.admin \
  roles/datastore.indexAdmin roles/serviceusage.serviceUsageConsumer roles/serviceusage.apiKeysViewer

echo "4/4 Autorizando os links de teste (qualquer branch)"
autoriza github-teste github-teste "assertion.ref.startsWith('refs/heads/')" \
  "projects/$PROJETO/roles/$PAPEL" roles/firebasehosting.admin \
  roles/serviceusage.serviceUsageConsumer roles/serviceusage.apiKeysViewer

echo
echo "Pronto! Número do projeto: $NUMERO"
