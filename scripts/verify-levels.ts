import { ALL_LEVELS } from '../src/levels';
import { verifyLevelSolvable } from '../src/sim/simulator';

function main(): void {
  console.log('==============================================================');
  console.log('  反重力实验室 · 无头物理自动关卡验证（Headless Solver）');
  console.log('==============================================================\n');

  let hasFailure = false;

  for (const level of ALL_LEVELS) {
    const res = verifyLevelSolvable(level);
    const status = res.solvable && res.targetTimeValid ? 'PASS' : 'FAIL';
    if (status === 'FAIL') {
      hasFailure = true;
    }

    const minTimeStr = res.minClearTime !== null ? `${res.minClearTime.toFixed(2)}s` : 'N/A';
    const allCoreTimeStr =
      res.allCoresClearTime !== null ? `${res.allCoresClearTime.toFixed(2)}s` : '未找到全核心路径';
    const suggestedTarget =
      res.minClearTime !== null ? `${(res.minClearTime * 1.15).toFixed(1)}s` : 'N/A';

    console.log(`[${status}] 关卡 ${res.levelId} 《${res.levelName}》`);
    console.log(`  - 可通关性     : ${res.solvable ? '✔ 存在不死通关路径' : '✖ 无法到达终点'}`);
    console.log(`  - 最短参考时间 : ${minTimeStr}（目标三星时间: ${res.targetTime.toFixed(1)}s，建议参考: ${suggestedTarget}）`);
    console.log(`  - 目标时间校验 : ${res.targetTimeValid ? '✔ 合理' : '✖ targetTime 小于最短可达时间'}`);
    console.log(
      `  - 全3核心路线  : ${res.allCoresSolvable ? `✔ 可集齐 3 核心（用时 ${allCoreTimeStr}）` : '⚠ 未找到 3 核心路线'}`
    );
    console.log(`  - 示例翻转时机 : [${res.minClearFlipTimes.join('s, ')}${res.minClearFlipTimes.length ? 's' : ''}]`);
    console.log(`  - 搜索状态数   : ${res.exploredStates}\n`);
  }

  if (hasFailure) {
    console.error('❌ 关卡验证未通过，请检查上述失败项。');
    process.exit(1);
  }

  console.log(`✅ 全部 ${ALL_LEVELS.length} 个关卡均通过 JSON 校验与无头物理可通关验证！`);
}

main();
