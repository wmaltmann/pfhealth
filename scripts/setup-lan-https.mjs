import { spawnSync } from 'node:child_process'
import { X509Certificate } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const certificateDirectory = join(homedir(), '.pfhealth', 'lan-https')
const caDirectory = join(certificateDirectory, 'ca')
const addresses = [...new Set(
  Object.values(networkInterfaces()).flatMap((interfaces) =>
    (interfaces ?? [])
      .filter((address) => address.family === 'IPv4' && !address.internal)
      .map((address) => address.address),
  ),
)]

mkdirSync(certificateDirectory, { recursive: true, mode: 0o700 })

function mkcert(args) {
  const result = spawnSync('mkcert', args, {
    env: { ...process.env, CAROOT: caDirectory },
    stdio: 'inherit',
  })

  if (result.error) {
    throw new Error(
      'Could not run mkcert. Install it, restart your terminal, and retry. '
      + 'On Windows: winget install --id FiloSottile.mkcert --exact. '
      + 'Other platforms: https://github.com/FiloSottile/mkcert#installation',
      { cause: result.error },
    )
  }
  if (result.status !== 0) {
    throw new Error(`mkcert failed (${result.signal ?? result.status}).`)
  }
}

mkcert([
  '-cert-file', join(certificateDirectory, 'server-cert.pem'),
  '-key-file', join(certificateDirectory, 'server-key.pem'),
  'localhost', '127.0.0.1', '::1', ...addresses,
])
chmodSync(join(certificateDirectory, 'server-key.pem'), 0o600)

const ca = new X509Certificate(readFileSync(join(caDirectory, 'rootCA.pem')))
const publicCertificate = fileURLToPath(
  new URL('../dist/pfhealth-root-ca.crt', import.meta.url),
)
writeFileSync(publicCertificate, ca.raw)

console.log('\nHTTPS LAN preview:')
for (const address of addresses) {
  console.log(`  https://${address}:4173/`)
}
console.log(`\niPad CA download: /pfhealth-root-ca.crt on the HTTPS preview`)
console.log(`Public CA file: ${publicCertificate}`)
console.log(`CA SHA-256 fingerprint: ${ca.fingerprint256}`)
console.log('Install and enable full trust for this CA on each test device.')
console.log(`For host trust, run mkcert -install with CAROOT=${caDirectory}.`)
console.log('Never share server-key.pem or rootCA-key.pem.')
