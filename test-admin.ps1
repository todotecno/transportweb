$s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$r = Invoke-WebRequest -Uri 'http://localhost:3000/api/dev-login' -Method Post -Body '{"userId":"cmxo6825s00011x9hyctgdgts"}' -ContentType 'application/json' -WebSession $s
"Login ADMIN status: " + $r.StatusCode

# Verify dashboard - ADMIN should see the same
$r2 = Invoke-WebRequest -Uri 'http://localhost:3000/dashboard/aprobador' -WebSession $s -UseBasicParsing
$r2.Content | Select-String -Pattern 'aprobador|ADMIN|Mi transporte|No hay tickets|Revisi' -Context 1,1