# 实施顺序
- [ ] 评审确认版本与范围，启动任务后刷新 Git 状态、标签和待发差异。确认隔离环境、设备、授权和 v0.3.0 正式安装包来源。
- [ ] 运行 npm run bump 0.4.0、cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml，审查 8 处清单、Cargo.lock，更新 CHANGELOG.md。
- [ ] 准备测试夹具、可重复执行的检查和报告模板，执行 npm run check:release -- --tag v0.4.0 与 npm run verify -- --coverage。记录未执行的可选检查。
- [ ] 固定候选提交。按 design.md 生成候选包并记录哈希，独立安装 npm 包，检查 CLI 和 MCP 报告版本。核对正式发布脚本不会在验收中被触发。
- [ ] 分别从干净环境和 v0.3.0 快照安装，依次跑 matrix.md。最后执行 30 分钟观测，回查数据和清理结果。
- [ ] 对每个缺陷记录严重度、复现步骤、影响、修复提交和复测结果。重新构建后按矩阵回归，提交放行或阻止发布报告。正式发布单独授权。
