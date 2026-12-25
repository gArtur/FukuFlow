const root = require('../package.json');
const backend = require('../server/package.json');
const rootLock = require('../package-lock.json');
const backendLock = require('../server/package-lock.json');

// Docker installs only server dependencies; pkg also resolves from the root.
// Keep both copies of shared declarations and their locked direct versions aligned.
const mismatches = [];
for (const [group, dependencies] of Object.entries({
    dependencies: backend.dependencies,
    devDependencies: backend.devDependencies,
})) {
    for (const [name, range] of Object.entries(dependencies)) {
        const rootRange = root[group][name];
        if (group === 'devDependencies' && !rootRange) continue;
        const rootVersion = rootLock.packages[`node_modules/${name}`]?.version;
        const backendVersion = backendLock.packages[`node_modules/${name}`]?.version;
        if (!rootRange || rootRange !== range || !rootVersion || rootVersion !== backendVersion) {
            mismatches.push(`${name}: root ${rootRange ?? 'missing'} (${rootVersion ?? 'missing'}), server ${range} (${backendVersion ?? 'missing'})`);
        }
    }
}

if (mismatches.length) {
    console.error('Shared dependency versions differ:\n' + mismatches.join('\n'));
    process.exitCode = 1;
} else {
    console.log('Shared root and server dependencies agree.');
}
