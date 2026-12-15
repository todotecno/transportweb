$s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$r = Invoke-WebRequest -Uri 'http://localhost:3000/api/dev-login' -Method Post -Body '{"userId":"cmxo6827k00021x9hdl16wpay"}' -ContentType 'application/json' -WebSession $s
$r.StatusCode
$r.Headers['Set-Cookie']

# Now try dashboard with the session
$r2 = Invoke-WebRequest -Uri 'http://localhost:3000/dashboard/aprobador' -WebSession $s -UseBasicParsing
$r2.Content | Select-String -Pattern 'aprobador|Revisi|Mi transporte|No hay tickets|TransportWeb|Ticket #|Aceptar|Rechazar|Ver detalle' -Context 1,1