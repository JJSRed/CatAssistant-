# Clicks at SWELL_X,SWELL_Y (physical screen pixels), then types SWELL_TEXT if set.
# Run by electron/main.cjs only after the user pressed Yes. Values come in through environment variables,
# so nothing the model wrote is ever parsed as PowerShell. Exit 3 = refused: the focused box is a password box.
$ErrorActionPreference = 'Stop'
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class SwellMouse {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
}
"@
[SwellMouse]::SetProcessDPIAware() | Out-Null
[SwellMouse]::SetCursorPos([int]$env:SWELL_X, [int]$env:SWELL_Y) | Out-Null
Start-Sleep -Milliseconds 80
[SwellMouse]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero) # left down
[SwellMouse]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero) # left up

$t = $env:SWELL_TEXT
if ($t) {
  Start-Sleep -Milliseconds 400
  Add-Type -AssemblyName UIAutomationClient, System.Windows.Forms
  $f = [System.Windows.Automation.AutomationElement]::FocusedElement
  if ($f -and $f.Current.IsPassword) { exit 3 }
  # Last line of defence: no Enter/Tab or other control keys, ever (main.cjs strips them too).
  $t = $t -replace '[\p{Cc}\u2028\u2029]+', ' '
  # SendKeys treats + ^ % ~ ( ) { } [ ] as commands: wrap each in braces so it types literally.
  $keys = $t -replace '[+^%~(){}\[\]]', '{$0}'
  [System.Windows.Forms.SendKeys]::SendWait($keys)
}
