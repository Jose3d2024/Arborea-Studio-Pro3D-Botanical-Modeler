with open('src/engine/sculptTreeBuilder.ts', 'r') as f:
    content = f.read()

# Add import type statement after the THREE import
new_import = "import type { RootButtressSpec, WeldedRootTubeStyle } from './roots/rootSystem';"
content = content.replace(
    "import * as THREE from 'three';",
    "import * as THREE from 'three';\n" + new_import
)

with open('src/engine/sculptTreeBuilder.ts', 'w') as f:
    f.write(content)

print('Added import type')
