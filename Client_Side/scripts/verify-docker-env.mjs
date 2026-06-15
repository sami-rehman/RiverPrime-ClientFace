const port = process.env.DOCKER_LOCAL_PORT || '8090';
const url = `http://127.0.0.1:${port}/env-config.js`;

const res = await fetch(url);
const text = await res.text();

if (!res.ok) {
  console.error(`HTTP ${res.status} from ${url}`);
  process.exit(1);
}

console.log(`OK ${url}\n`);
console.log(text);

try {
  const json = text.replace(/^window\.__ENV__\s*=\s*/, '').replace(/;\s*$/, '');
  const obj = JSON.parse(json);
  const empty = Object.entries(obj).filter(([, v]) => !v);
  if (empty.length === Object.keys(obj).length) {
    console.warn(
      '\nWarning: all values are empty. Set REACT_APP_* in Client_Portal/.env or export them before compose.'
    );
  }
} catch {
  // non-JSON output; already printed
}
