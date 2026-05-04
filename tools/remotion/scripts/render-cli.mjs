import {spawn} from 'node:child_process';

const [, , outputFile = 'out/final.mp4', propsJson = '{}'] = process.argv;
const child = spawn('npx', ['remotion', 'render', 'src/index.ts', 'DailyAiNews', outputFile, '--props', propsJson], {
  stdio: 'inherit',
  shell: true,
});
child.on('exit', (code) => process.exit(code ?? 1));
