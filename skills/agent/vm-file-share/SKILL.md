---
name: vm-file-share
description: "Use when a VM needs a file from the host."
---

# VM File Share

On the Mac:

```bash
SHARE="$HOME/Library/Application Support/com.chektek.parallels-connect/share"
cp <file> "$SHARE/"
open -g "streamdeck://plugins/message/com.chektek.parallels-connect/file-share/start?streamdeck=hidden"
```

In the VM: `curl -fO http://10.211.55.2:8000/<name>`

When done, delete the files you added. If the server was off before, stop it:

```bash
open -g "streamdeck://plugins/message/com.chektek.parallels-connect/file-share/stop?streamdeck=hidden"
```

- To run PowerShell in the VM, share a `.ps1` file and run it. Do not send inline PowerShell through the Mac shell.
- Scripts print one line per check: the result and the value. Do not print full object or JSON dumps.
- Do not share secrets.
- If it does not work, stop and tell the user. Do not move files a different way.
