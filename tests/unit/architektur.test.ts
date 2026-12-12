import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// TC-01.4: src/core darf weder React noch Browser-APIs verwenden.
const eslint = new ESLint();

async function lintAs(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages.map((m) => m.ruleId) ?? [];
}

describe('Architekturregel src/core (TC-01.4)', () => {
  it('meldet einen React-Import in src/core als Fehler', async () => {
    const rules = await lintAs(
      'src/core/__pruefung__.ts',
      "import { useState } from 'react';\nexport const x = useState;\n",
    );
    expect(rules).toContain('no-restricted-imports');
  });

  it('meldet Browser-Globals wie localStorage in src/core als Fehler', async () => {
    const rules = await lintAs(
      'src/core/__pruefung__.ts',
      "export const x = () => localStorage.getItem('a');\n",
    );
    expect(rules).toContain('no-restricted-globals');
  });

  it('meldet einen Import aus src/ui in src/core als Fehler', async () => {
    const rules = await lintAs(
      'src/core/__pruefung__.ts',
      "import { App } from '../ui/App';\nexport const x = App;\n",
    );
    expect(rules).toContain('no-restricted-imports');
  });

  it('erlaubt React in src/ui', async () => {
    const rules = await lintAs(
      'src/ui/__pruefung__.tsx',
      "import { useState } from 'react';\nexport const x = useState;\n",
    );
    expect(rules).not.toContain('no-restricted-imports');
  });
});
