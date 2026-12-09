with open('src/engine/sculptTreeBuilder.ts', 'r') as f:
    content = f.read()

# Remove duplicate re-export - keep only one
old = "export type { RootButtressSpec } from './roots/rootSystem';\\nexport type { RootButtressSpec } from './roots/rootSystem';"
new = "export type { RootButtressSpec } from './roots/rootSystem';"

content = content.replace(old, new)

with open('src/engine/sculptTreeBuilder.ts', 'w') as f:
    f.write(content)

print('Fixed duplicate re-export')
