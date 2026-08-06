[CmdletBinding()]
param(
  [Parameter(Mandatory)]
  [string]$ProjectId,

  [Parameter(Mandatory)]
  [string]$Region,

  [Parameter(Mandatory)]
  [string]$ArtifactRepository,

  [Parameter(Mandatory)]
  [string]$CloudSqlConnectionName,

  [Parameter(Mandatory)]
  [string]$ApiServiceAccount,

  [Parameter(Mandatory)]
  [string]$WebServiceAccount,

  [Parameter(Mandatory)]
  [string]$DatabaseSecret,

  [Parameter(Mandatory)]
  [string]$GeminiSecret,

  [Parameter(Mandatory)]
  [ValidateRange(1, [int]::MaxValue)]
  [int]$DatabaseSecretVersion,

  [Parameter(Mandatory)]
  [ValidateRange(1, [int]::MaxValue)]
  [int]$GeminiSecretVersion,

  [Parameter(Mandatory)]
  [string]$FirebaseApiKey,

  [Parameter(Mandatory)]
  [string]$FirebaseAuthDomain,

  [Parameter(Mandatory)]
  [string]$FirebaseAppId,

  [string]$GeminiModel = "gemini-3.6-flash",
  [string]$ImageTag
)

$ErrorActionPreference = "Stop"

function Invoke-Gcloud {
  param([Parameter(Mandatory)][string[]]$Arguments)

  & gcloud @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "gcloud command failed: gcloud $($Arguments -join ' ')"
  }
}

if (-not (Get-Command gcloud -ErrorAction SilentlyContinue)) {
  throw "Google Cloud CLI (gcloud) is required."
}

if (-not $ImageTag) {
  $ImageTag = (& git rev-parse --short HEAD).Trim()
  if ($LASTEXITCODE -ne 0 -or -not $ImageTag) {
    throw "ImageTag is required when the current directory is not a Git checkout."
  }
}

$apiService = "smart-education-api-staging"
$webService = "smart-education-web-staging"
$migrationJob = "smart-education-migrate-staging"
$apiImage = "$Region-docker.pkg.dev/$ProjectId/$ArtifactRepository/api:$ImageTag"
$webImage = "$Region-docker.pkg.dev/$ProjectId/$ArtifactRepository/web:$ImageTag"
$databaseSocketPath = "/cloudsql/$CloudSqlConnectionName/.s.PGSQL.5432"
$secretReference = "DATABASE_URL=$DatabaseSecret`:$DatabaseSecretVersion,GEMINI_API_KEY=$GeminiSecret`:$GeminiSecretVersion"

Invoke-Gcloud -Arguments @("config", "set", "project", $ProjectId)
Invoke-Gcloud -Arguments @(
  "services",
  "enable",
  "artifactregistry.googleapis.com",
  "cloudbuild.googleapis.com",
  "run.googleapis.com",
  "secretmanager.googleapis.com",
  "sqladmin.googleapis.com"
)

& gcloud artifacts repositories describe $ArtifactRepository --location=$Region *> $null
if ($LASTEXITCODE -ne 0) {
  throw "Artifact Registry repository '$ArtifactRepository' must exist in region '$Region'."
}

Invoke-Gcloud -Arguments @(
  "builds",
  "submit",
  ".",
  "--config=infra/gcp/cloudbuild-api.yaml",
  "--substitutions=_IMAGE=$apiImage"
)

Invoke-Gcloud -Arguments @(
  "run",
  "jobs",
  "deploy",
  $migrationJob,
  "--image=$apiImage",
  "--region=$Region",
  "--service-account=$ApiServiceAccount",
  "--set-cloudsql-instances=$CloudSqlConnectionName",
  "--set-env-vars=DATABASE_SOCKET_PATH=$databaseSocketPath",
  "--set-secrets=DATABASE_URL=$DatabaseSecret`:$DatabaseSecretVersion",
  "--command=node",
  "--args=dist/db/migrate.js",
  "--tasks=1",
  "--parallelism=1",
  "--max-retries=0",
  "--task-timeout=10m",
  "--execute-now",
  "--wait"
)

Invoke-Gcloud -Arguments @(
  "run",
  "deploy",
  $apiService,
  "--image=$apiImage",
  "--region=$Region",
  "--service-account=$ApiServiceAccount",
  "--allow-unauthenticated",
  "--execution-environment=gen2",
  "--port=8080",
  "--cpu=1",
  "--memory=512Mi",
  "--concurrency=40",
  "--timeout=30s",
  "--min-instances=0",
  "--max-instances=3",
  "--set-cloudsql-instances=$CloudSqlConnectionName",
  "--set-env-vars=FIREBASE_PROJECT_ID=$ProjectId,GEMINI_MODEL=$GeminiModel,DATABASE_SOCKET_PATH=$databaseSocketPath,WEB_ORIGIN=https://staging.invalid",
  "--set-secrets=$secretReference",
  "--startup-probe=httpGet.path=/ready,httpGet.port=8080,initialDelaySeconds=0,periodSeconds=5,timeoutSeconds=3,failureThreshold=24",
  "--liveness-probe=httpGet.path=/health,httpGet.port=8080,periodSeconds=30,timeoutSeconds=3,failureThreshold=3"
)

$apiUrl = (& gcloud run services describe $apiService --region=$Region --format="value(status.url)").Trim()
if ($LASTEXITCODE -ne 0 -or -not $apiUrl) {
  throw "Could not read the deployed API URL."
}

$webSubstitutions = @(
  "_IMAGE=$webImage",
  "_NEXT_PUBLIC_API_URL=$apiUrl",
  "_NEXT_PUBLIC_FIREBASE_API_KEY=$FirebaseApiKey",
  "_NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=$FirebaseAuthDomain",
  "_NEXT_PUBLIC_FIREBASE_PROJECT_ID=$ProjectId",
  "_NEXT_PUBLIC_FIREBASE_APP_ID=$FirebaseAppId"
) -join ","
Invoke-Gcloud -Arguments @(
  "builds",
  "submit",
  ".",
  "--config=infra/gcp/cloudbuild-web.yaml",
  "--substitutions=$webSubstitutions"
)

Invoke-Gcloud -Arguments @(
  "run",
  "deploy",
  $webService,
  "--image=$webImage",
  "--region=$Region",
  "--service-account=$WebServiceAccount",
  "--allow-unauthenticated",
  "--execution-environment=gen2",
  "--port=8080",
  "--cpu=1",
  "--memory=512Mi",
  "--concurrency=80",
  "--timeout=30s",
  "--min-instances=0",
  "--max-instances=3",
  "--startup-probe=httpGet.path=/,httpGet.port=8080,initialDelaySeconds=0,periodSeconds=5,timeoutSeconds=3,failureThreshold=24",
  "--liveness-probe=httpGet.path=/,httpGet.port=8080,periodSeconds=30,timeoutSeconds=3,failureThreshold=3"
)

$webUrl = (& gcloud run services describe $webService --region=$Region --format="value(status.url)").Trim()
if ($LASTEXITCODE -ne 0 -or -not $webUrl) {
  throw "Could not read the deployed web URL."
}

Invoke-Gcloud -Arguments @(
  "run",
  "services",
  "update",
  $apiService,
  "--region=$Region",
  "--update-env-vars=WEB_ORIGIN=$webUrl"
)

Write-Output "API_URL=$apiUrl"
Write-Output "WEB_URL=$webUrl"
