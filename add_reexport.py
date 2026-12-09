with open('src/engine/sculptTreeBuilder.ts', 'r') as f:
    content = f.read()

# Add re-export statement after the import from '../types/botany'
marker = "} from '../types/botany';"
if marker in content:
    content = content.replace(marker, marker + "\nexport type { RootButtressSpec } from './roots/rootSystem';")
    
with open('src/engine/sculptTreeBuilder.ts', 'w') as f:
    f.write(content)

print('Added re-export')
