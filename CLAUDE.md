# Tarazu / Antigravity — Piyush's workspace

Read README.md, docs/SYSTEMS.md and docs/PHONE.md first. The current task stops at V1 manual review. Keep the previous repository read-only. Use only the selected pinned sources via tools/setup.mjs. Do not copy old project roots, production settings or Git history.

1. Verify the workspace, git status, origin and HEAD. If not a checkout, explain how to clone into an empty directory. Preserve existing files.
2. On Windows use Node 22 or 24, npm.cmd ci, npm.cmd run baseline, npm.cmd start. Report the actual pass/fail count. No need to change system execution policy.
3. If setup fails, fix only reproducible V1 setup defects. Never relax checksums or test expectations. Do not change detector parameters until a baseline exists.
4. Explain how to run the manual packet tests in Chrome, then STOP. Wait for Piyush's physical test results and explicit approval before proceeding. Do not mark a hardware test passed based on a fake stream or typed digits.
5. Never include .reference, .lab, customer records, raw captures, archives, credentials or weights in commits. Do not deploy, train, change app UI or edit the old app as part of this checkpoint.

## Standing instruction: version links (V1–V6)

- Keep every version independently runnable for later phone testing. Record its exact commit (or private snapshot), port, URL and start command in docs/VERSION_LINKS.md, and keep tools/start-version.mjs in step. Never reuse a port: each version's offline cache and test data stay separate.
- Start no server until Piyush asks for a browser link. Then start only the requested versions with `node tools/start-version.mjs V2`, open `/__version` to verify version and commit, set up ADB reverse if an authorized phone is connected, and reply with just the clickable URL, or one labelled link per version. If something prevents it, give the exact step needed instead of a broken link.
- Never serve the latest build under an older version's name. Before changing uncommitted work of a version, save a private snapshot outside Git in E:\Tarazu-versions.
- Local servers only. For this, never deploy, switch the working checkout, overwrite ongoing work, create branches, or clear browser storage, photos or exports.
