# Kept versions

Each version runs from its own folder outside Git (`E:\Tarazu-versions`), on its own port. The working checkout is not used or changed. No server runs until one is asked for.

| Version | Source | Local URL | Start command |
| --- | --- | --- | --- |
| V1, barcode check | commit `cef070390b2b7834a277843e3f7e3b5d6902a0f7` | http://127.0.0.1:4181/ | `node tools/start-version.mjs V1` |
| V2, product lookup | commit `5d9db6a89cd94776212dae0de07555bd21ffc8da` | http://127.0.0.1:4173/ | `node tools/start-version.mjs V2` |
| V3, camera reading. Short phone test on the iQOO, 27 December 2026 | snapshot `053921ff9dcf38ac5de552b35358828da3c1121f547912f48fc0c82b02132dc2` | http://127.0.0.1:4183/ | `node tools/start-version.mjs V3` |
| V3.1, V3 and a way of reading that [refuses a second barcode](V31_SECOND_BARCODE.md). Short phone test on the iQOO, 27 December 2026 | snapshot `1ca8c1e199e0f16da54e04a9a9ca44c79d90d8ad9c184583c767a9d88825fecc` | http://127.0.0.1:4187/ | `node tools/start-version.mjs V3.1` |
| V3.2, V3.1 with a [second look before it refuses](V31_SECOND_BARCODE.md). Short phone test on the realme, 27 December 2026 | snapshot `ef6f9ac5b341ed95412eb12b161872450f0fecc3f6f9dd64764dcde29b410a1c` | http://127.0.0.1:4188/ | `node tools/start-version.mjs V3.2` |
| V3.3, reads like V3 and refuses like V3.2. Not committed. Short phone test on the realme, 27 December 2026 | snapshot `40f0ff418882462c689a98aa1632d8d7e6597fa0ebc6032fe71505595aa16606` | http://127.0.0.1:4189/ | `node tools/start-version.mjs V3.3` |
| V4, photo tools. Nothing trained | in the working checkout, see [V4](V4_DATA_PLAN.md) | none, it is a command | none |
| V5, label text experiment: paste text, no camera. Not committed | snapshot `464b02978c14be8ea7a0127a467b7fea0793b31d29333956b7d2b05f0021b4b2` | http://127.0.0.1:4185/ | `node tools/start-version.mjs V5` |
| V5.1, [label photo read on the device](EXPERIMENTS.md). Not committed, 2 packs on the iQOO | snapshot `2620b2611f3cf7c587860519e9ccbec7a36b083e055d4be7b9ad7acbca9df2c4` | http://127.0.0.1:4190/ | `node tools/start-version.mjs V5.1` |
| V5.2, [reads sideways photos and uneven columns](EXPERIMENTS.md). Not committed, 1 pack on the iQOO | snapshot `2b63e82fd9a3e4ff543c059aeafaa4c0c9a83f177d37ab5ce14856e3c1b448a9` | http://127.0.0.1:4195/ | `node tools/start-version.mjs V5.2` |
| V5.3, [erases sideways print, points out doubtful characters](EXPERIMENTS.md). Not committed, 2 new packs on the iQOO | snapshot `12f93dd21f4c71fe5d7fba391c73672287126182d64c01205de79b42ef4dc82e` | http://127.0.0.1:4196/ | `node tools/start-version.mjs V5.3` |
| V5.4, [reads dotted print, guards the MRP](EXPERIMENTS.md). Not committed, 4 known packs on the iQOO | snapshot `17e01d326ce990cf6a97a881308ab3fa5c43730e823ad0c0048a24768f12378a` | http://127.0.0.1:4197/ | `node tools/start-version.mjs V5.4` |
| V5.5, [same reading as V5.4, less work](EXPERIMENTS.md). Not committed, 2 known packs on the iQOO | snapshot `091627ec3912098ad895ab9d339aee4e5b321c0df8d7f1ee1d4a340b720add3d` | http://127.0.0.1:4198/ | `node tools/start-version.mjs V5.5` |
| V5.6, [lists values without a heading, a person says what they are](EXPERIMENTS.md). Not committed, 2 known packs on the realme | snapshot `7ff8ebd90dd533fe8e08d8eeea00ae0a96f561ac00d8ed0d856c2b3852daceab` | http://127.0.0.1:4199/ | `node tools/start-version.mjs V5.6` |
| V5.7, [matches a cut-off column, warns about the ₹ sign](EXPERIMENTS.md). Not committed, not phone tested | snapshot `0d4b5cc177feeabc5712da319721ff0b94def965d108bae263adf9f1bac3f0af` | http://127.0.0.1:4200/ | `node tools/start-version.mjs V5.7` |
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
