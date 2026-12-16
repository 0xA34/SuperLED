import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

// Chỉ áp dụng cho bản production mặc định/API thật, không áp dụng bản demo có mock.
const forbidden = ['Demo@2026', '837461', 'led-mock-chaos', 'Mô phỏng: rút mạng', 'hcm.admin', 'SimulatorPage-', 'Môi trường mô phỏng — không nhập'];
async function visit(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await visit(file));
    else if (/\.(js|html|css|map)$/.test(entry.name)) {
      const text = await readFile(file, 'utf8');
      for (const word of forbidden) if (text.includes(word) || entry.name.includes(word)) found.push(`${file}: ${word}`);
    }
  }
  return found;
}
try {
  const findings = await visit('dist');
  if (findings.length) { process.stderr.write(`${findings.join('\n')}\n`); process.exitCode = 1; }
  else process.stdout.write('dist: không phát hiện chuỗi demo bị cấm\n');
} catch (error) { process.stderr.write(`Không kiểm tra được dist: ${error.message}\n`); process.exitCode = 1; }
