// Dependency-free policy check. Run after any manifest/lockfile change.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
for(const [name,version] of Object.entries({...pkg.dependencies,...pkg.devDependencies}))assert.match(version,/^\d+\.\d+\.\d+$/,`Pin ${name} exactly`);
assert.equal(pkg.packageManager,'pnpm@10.28.2','Review package-manager changes explicitly');
const lock=fs.readFileSync('pnpm-lock.yaml','utf8');
assert(!/tarball:|git\+|github:|https?:\/\//.test(lock),'Review non-registry dependency sources');
const resolutions=lock.match(/^\s+resolution:.*$/gm)||[];
assert(resolutions.length>0);
for(const line of resolutions)assert.match(line,/integrity: sha512-/,'Every package needs SHA-512 registry integrity');
const npmrc=fs.readFileSync('.npmrc','utf8');
assert(npmrc.includes('ignore-scripts=true'));assert(npmrc.includes('verify-store-integrity=true'));
const policy=fs.readFileSync('pnpm-workspace.yaml','utf8');
assert(policy.includes('minimumReleaseAge: 1440'));assert(policy.includes('blockExoticSubdeps: true'));assert(policy.includes('onlyBuiltDependencies: []'));
console.log(`Supply-chain policy passed: ${resolutions.length} locked packages.`);
