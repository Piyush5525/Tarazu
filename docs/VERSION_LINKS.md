# Kept versions

Each version runs from its own folder outside Git (`E:\Tarazu-versions`), on its own port. The working checkout is not used or changed. No server runs until one is asked for.

| Version | Source | Local URL | Start command |
| --- | --- | --- | --- |
| V1, barcode check | commit `cef070390b2b7834a277843e3f7e3b5d6902a0f7` | http://127.0.0.1:4181/ | `node tools/start-version.mjs V1` |
| V2, product lookup | commit `5d9db6a89cd94776212dae0de07555bd21ffc8da` | http://127.0.0.1:4173/ | `node tools/start-version.mjs V2` |
| V3, camera reading. Short phone test on the iQOO, 27 December 2026 | snapshot `053921ff9dcf38ac5de552b35358828da3c1121f547912f48fc0c82b02132dc2` | http://127.0.0.1:4183/ | `node tools/start-version.mjs V3` |
| V3.1, V3 and a way of reading that [refuses a second barcode](V31_SECOND_BARCODE.md). Short phone test on the iQOO, 27 December 2026 | snapshot `1ca8c1e199e0f16da54e04a9a9ca44c79d90d8ad9c184583c767a9d88825fecc` | http://127.0.0.1:4187/ | `node tools/start-version.mjs V3.1` |
| V3.2, V3.1 with a [second look before it refuses](V31_SECOND_BARCODE.md). Short phone test on the realme, 27 December 2026 | snapshot `ef6f9ac5b341ed95412eb12b161872450f0fecc3f6f9dd64764dcde29b410a1c` | http://127.0.0.1:4188/ | `node tools/start-version.mjs V3.2` |
| V4, photo tools. Nothing trained | in the working checkout, not committed | none, it is a command | none |
| V5, label text experiment: paste text, no camera. Not committed | snapshot `464b02978c14be8ea7a0127a467b7fea0793b31d29333956b7d2b05f0021b4b2` | http://127.0.0.1:4185/ | `node tools/start-version.mjs V5` |
| V6, hand-off trial with a practice ledger | in the working checkout and in the V5 snapshot | none, it is tests | none |

- V3, V3.1 and V3.2 now have commits too. The start command still uses the kept snapshots, because those are the builds that were tested on the phones.
- Run the command from the project folder and leave the terminal open. **Ctrl+C** stops it. Several versions can be named in one command.
- Before serving, the command checks every source file against the commit or the snapshot, and every built file against the kept build. It refuses to start if anything differs.
- `/__version` on the same address shows which version, commit or snapshot is really running.
- V2 keeps port 4173 because the test links saved on the phone belong to that address. V3 and later work, including `npm start`, use 4183. Ports 4184 and 4186 stay reserved for V4 and V6.
- If a phone is connected and authorized, the command also sets up ADB reverse. Otherwise it says what is missing.
- `node tools/start-version.mjs --prepare V2` builds and checks a copy without starting a server.
- `node tools/start-version.mjs --snapshot V3` keeps uncommitted work. An existing folder is renamed, never deleted. The printed hash goes into the command's list and into this table.
- `V3-safety-baseline` in the same folder is V2 with only the camera-frame fix. It is for comparisons and has no start command.
