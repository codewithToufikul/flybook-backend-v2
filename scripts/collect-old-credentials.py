"""পুরনো fly-book-server code থেকে EPS/AWS credential নিয়ে .env.credentials বানায়।
Value গুলো screen-এ দেখায় না। চালাও: python3 scripts/collect-old-credentials.py
"""
import pathlib
import re

OLD = pathlib.Path.home() / "project" / "fly-book-server"
OUT = pathlib.Path(__file__).resolve().parent.parent / ".env.credentials"
MAPPING = {
    "EPS_STORE_ID": "EPS_STORE_ID",
    "EPS_USER_NAME": "EPS_USER_NAME",
    "EPS_PASSWORD": "EPS_PASSWORD",
    "EPS_HASH_KEY": "EPS_HASH_KEY",
    "AWS_ACCESS_KEY_ID": "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY": "AWS_SECRET_ACCESS_KEY",
    "AWS_REGION": "AWS_REGION",
    "AWS_S3_BUCKET_NAME": "AWS_S3_BUCKET_NAME",
    "MIMSMS_API_KEY": "MIMSMS_API_KEY",
    "MIMSMS_SENDER_NAME": "MIMSMS_SENDER_ID",
}

found = {}
for file in OLD.rglob("*.js"):
    if "node_modules" in str(file):
        continue
    text = file.read_text(errors="ignore")
    for old_name, new_name in MAPPING.items():
        if new_name in found:
            continue
        match = re.search(
            r"process\.env\." + old_name + r"\s*(?:\|\||\?\?)\s*[\"']([^\"']+)[\"']",
            text,
        )
        if match:
            found[new_name] = match.group(1)

OUT.write_text("\n".join(f"{key}={value}" for key, value in found.items()) + "\n")
print("বসানো হয়েছে:", ", ".join(sorted(found.keys())))
missing = [name for name in MAPPING.values() if name not in found]
if missing:
    print("পুরনো code-এ পাওয়া যায়নি:", ", ".join(missing))
