const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '..')
const mirrorDir = path.join(root, 'public-source-docs')

const docs = [
  {
    from: 'src/app/api/patterns/embodied/route.ts',
    to: 'kubrick-route.ts',
  },
  {
    from: 'src/app/api/patterns/embodied/route.ts',
    to: 'embodied-route.ts',
  },
  {
    from: 'src/components/desktop/ImportPage.tsx',
    to: 'import-page.tsx',
  },
  {
    from: 'src/components/desktop/ExhaustionTest.tsx',
    to: 'exhaustion-test.tsx',
  },
  {
    from: 'docs/embodiment-test.md',
    to: 'kubrick-test-results.md',
  },
  {
    from: 'docs/kubrick-validation-brief.md',
    to: 'kubrick-validation-brief.md',
  },
]

fs.mkdirSync(mirrorDir, { recursive: true })

for (const doc of docs) {
  const sourcePath = path.join(root, doc.from)
  fs.copyFileSync(sourcePath, path.join(mirrorDir, doc.to))
}

const readme = [
  '# aenternet source docs',
  '',
  'These are exact copies of selected Kubrick classification implementation and validation files from the private aenternet repository.',
  '',
  '`kubrick-route.ts` is the production classifier implementation. `embodied-route.ts` is kept as a legacy compatibility name for the same file while the private app eases from the old internal route name to the public Kubrick language.',
  '',
  ...docs.map(doc => `- ${doc.to} — copied from \`${doc.from}\``),
  '',
].join('\n')

fs.writeFileSync(path.join(mirrorDir, 'README.md'), readme)
