with open('src/engine/sculptTreeBuilder.ts', 'r') as f:
    content = f.read()

# Remove the second occurrence of the re-export
lines = content.split('\n')
new_lines = []
found = False
for line in lines:
    if 'export type { RootButtressSpec } from \'./roots/rootSystem\';' in line:
        if found:
            continue  # skip this duplicate
        found = True
    new_lines.append(line)

content = '\n'.join(new_lines)

with open('src/engine/sculptTreeBuilder.ts', 'w') as f:
    f.write(content)

print('Fixed duplicate re-export')
