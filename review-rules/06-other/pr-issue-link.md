# PR 的 issue 关联

<!-- review-rule: RR-OTH-PR-ISSUE-LINK -->

## 严格禁止

- <!-- check: 001 --> 被审查的 PR 描述不得缺少驱动改动的 issue 关联；无关编号、仅出现在代码块/行内代码/HTML 注释的编号不算，空描述视为缺失。

> 审查约束／处理说明：脚本在内容审查前检查，缺失返回 `reject`；模型不得重复判断未提供的描述。描述更新后重新检查。

## 建议

> 审查约束／处理说明：使用 `#123`、`owner/repo#123` 或完整 GitHub issue URL。
> 审查约束／处理说明：合并应关闭 issue 时用 `Closes/Fixes/Resolves #123`，只关联时用 `Refs #123`。
