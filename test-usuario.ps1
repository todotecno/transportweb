$s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$r = Invoke-WebRequest -Uri 'http://localhost:3000/api/dev-login' -Method Post -Body '{"userId":"cmxo6829b00061x9hcz1aaipy"}' -ContentType 'application/json' -WebSession $s
"Login USER status: " + $r.StatusCode

# Verify dashboard/usuario
$r2 = Invoke-WebRequest -Uri 'http://localhost:3000/dashboard/usuario' -WebSession $s -UseBasicParsing
$r2.Content | Select-String -Pattern 'Usuario|NORMAL|Mi transporte|Transportes Express|Ticket #|Nuevo ticket|origen|destino' -Context 1,1