// 用法（在 docs/demos/floor-088/ 下）：node --import ./tests/register-three.mjs --test "tests/*.test.mjs"
import { register } from 'node:module';
register('./three-loader.mjs', import.meta.url);
