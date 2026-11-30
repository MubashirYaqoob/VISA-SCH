# Generates FICTIONAL demo documents for Visa Sach (Windows PowerShell 5.1).
# Every company, person and number below is invented. Each image is labelled as a sample.
Add-Type -AssemblyName System.Drawing

$out = Join-Path $PSScriptRoot "..\public\samples"
New-Item -ItemType Directory -Force $out | Out-Null

function New-Doc($path, $lines, $bg = "White", $width = 900, $height = 1150) {
  $bmp = New-Object System.Drawing.Bitmap $width, $height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.TextRenderingHint = "AntiAlias"
  $g.Clear([System.Drawing.Color]::FromName($bg))
  $y = 40
  foreach ($l in $lines) {
    $size = if ($l.size) { $l.size } else { 18 }
    $style = if ($l.bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
    $font = New-Object System.Drawing.Font($(if ($l.font) { $l.font } else { "Arial" }), $size, $style)
    $color = if ($l.color) { [System.Drawing.Color]::FromName($l.color) } else { [System.Drawing.Color]::Black }
    $brush = New-Object System.Drawing.SolidBrush $color
    $x = if ($l.x) { $l.x } else { 50 }
    $g.DrawString($l.t, $font, $brush, $x, $y)
    $y += [int]($size * 1.9) + $(if ($l.gap) { $l.gap } else { 0 })
  }
  $foot = New-Object System.Drawing.Font("Arial", 11, [System.Drawing.FontStyle]::Italic)
  $g.DrawString("FICTIONAL SAMPLE - created for Visa Sach hackathon demo. Not a real document.", $foot, [System.Drawing.Brushes]::Gray, 50, $height - 40)
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

# ---- FRAUD SET ----
New-Doc (Join-Path $out "fraud-1-offer-letter.png") @(
  @{ t = "ZARQA-SAHRA TRADING L.L.C"; size = 30; bold = $true; color = "DarkGreen" },
  @{ t = "Dubai, United Arab Emirates"; size = 14; color = "Gray" },
  @{ t = "Email: hr.zarqasahra.dxb@gmail.com   |   Tel: +971 55 000 1234"; size = 13; color = "Gray"; gap = 20 },
  @{ t = "OFFER OF EMPLYMENT"; size = 24; bold = $true; gap = 10 },
  @{ t = "Date: 02 November 2026" },
  @{ t = "Dear Candidate,"; gap = 10 },
  @{ t = "We are pleased to offer you the position of HEAVY DRIVER" },
  @{ t = "at Zarqa-Sahra Trading L.L.C, Dubai." ; gap = 10 },
  @{ t = "Basic Salary:  AED 2,500 per month" ; bold = $true },
  @{ t = "Accommodation: Provided by company" },
  @{ t = "Contract Period: 2 years" ; gap = 10 },
  @{ t = "Visa processing will be done through our authorised agent" },
  @{ t = "QUICKFLY OVERSEAS (Rawalpindi). Kindly complete the visa fee" },
  @{ t = "payment within 3 days to secure your seat." ; gap = 30 },
  @{ t = "Regards,"; },
  @{ t = "HR Manager"; bold = $true },
  @{ t = "[ stamp missing ]"; color = "LightGray"; size = 14 }
)

New-Doc (Join-Path $out "fraud-2-contract.png") @(
  @{ t = "EMPLOYMENT CONTRACT"; size = 28; bold = $true; color = "Navy" },
  @{ t = "Zarqa-Sehra Construction Co."; size = 18; bold = $true },
  @{ t = "Sharjah, U.A.E"; size = 14; color = "Gray"; gap = 20 },
  @{ t = "1. Position: Site Engineer" },
  @{ t = "2. Monthly Salary: AED 1,500 (one thousand five hundred)" },
  @{ t = "3. Working hours: 12 hours per day, 6 days per week" },
  @{ t = "4. Overtime: Not applicable" },
  @{ t = "5. The employee shall pay all visa, ticket and medical" },
  @{ t = "   charges in advance to the recruiting agent." },
  @{ t = "6. Passport will be kept by the employer for safe custody." },
  @{ t = "7. Contract Period: 3 years"; gap = 30 },
  @{ t = "Recruiting Agent: Quickfly Overseas Employment Promoter" },
  @{ t = "OEP Licence No: ____________"; gap = 30 },
  @{ t = "Employer Signature: ____________      Employee: ____________" }
)

New-Doc (Join-Path $out "fraud-3-agent-chat.png") @(
  @{ t = "WhatsApp  -  Quickfly Overseas Agent"; size = 20; bold = $true; color = "DarkGreen"; gap = 15 },
  @{ t = "Agent: Assalam o alaikum bhai, Dubai driver visa ready hai"; x = 50 },
  @{ t = "Agent: Sirf 2 seats baqi hain, jaldi karein"; x = 50 },
  @{ t = "You: Kitni fees hai?"; x = 420; color = "DarkBlue" },
  @{ t = "Agent: Total 6 lakh. Poori payment advance hogi"; x = 50 },
  @{ t = "Agent: 100% guaranteed visa, koi interview nahi"; x = 50 },
  @{ t = "You: Office kahan hai? Main aa jata hoon"; x = 420; color = "DarkBlue" },
  @{ t = "Agent: Office abhi shift ho raha hai, aap bas payment karein"; x = 50 },
  @{ t = "Agent: JazzCash: 0300-1234567 (Imran Ali)"; x = 50; bold = $true },
  @{ t = "Agent: Payment ka screenshot bhej dein, kal tak visa aa jayega"; x = 50 }
) "WhiteSmoke" 900 700

Write-Output "Samples written to $out"
Get-ChildItem $out | Select-Object Name, Length
