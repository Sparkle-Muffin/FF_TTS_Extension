0️⃣ Paste this link into Firefox address bar:
about:debugging#/runtime/this-firefox

1️⃣ Click "Load Temporary Add-on" and choose "manifest.json"

3️⃣ Install Piper HTTP API (create a separate project for it):
https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/API_HTTP.md

4️⃣ Run Piper on a server (add --cuda flag to utilize GPU)
python -m piper.http_server -m pl_PL-darkman-medium --cuda
