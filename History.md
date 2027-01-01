# Changelog

## [5.3.4](https://github.com/cyjake/ssh-config/compare/v5.3.3...v5.3.4) (2027-01-01)


### Bug Fixes

* add up SendEnv from every matching line ([#136](https://github.com/cyjake/ssh-config/issues/136)) ([4276a56](https://github.com/cyjake/ssh-config/commit/4276a5641622468dabc32b58ff14cb6bfe1ed23e))
* match ? exactly once and combine mixed-case SendEnv directives ([#138](https://github.com/cyjake/ssh-config/issues/138)) ([ac3881e](https://github.com/cyjake/ssh-config/commit/ac3881ecb8c31beca916751892517c0e6d58b18c))

## [5.3.3](https://github.com/cyjake/ssh-config/compare/v5.3.2...v5.3.3) (2026-12-19)


### Bug Fixes

* a keyword without a value no longer takes the next line ([#132](https://github.com/cyjake/ssh-config/issues/132)) ([08f83d0](https://github.com/cyjake/ssh-config/commit/08f83d057653b69fa95944d2ff38f9dc3547c70f))
* expand %h in HostName before Match host checks it ([#134](https://github.com/cyjake/ssh-config/issues/134)) ([47ffb88](https://github.com/cyjake/ssh-config/commit/47ffb88abc7a3ff1d19fb50a1e235f17421f929a))
* keep the quotes of a single quoted value in multi-value directives ([#135](https://github.com/cyjake/ssh-config/issues/135)) ([35d8e8d](https://github.com/cyjake/ssh-config/commit/35d8e8d221bd40f59243b1af136e573d81a760f9))

## [5.3.2](https://github.com/cyjake/ssh-config/compare/v5.3.1...v5.3.2) (2026-12-02)


### Bug Fixes

* negated Match criteria, and Match with lowercase hostname or user ([#128](https://github.com/cyjake/ssh-config/issues/128)) ([119a07a](https://github.com/cyjake/ssh-config/commit/119a07a4913bc7bc2a4fd57b05019bc366dd60ab))

## [5.3.1](https://github.com/cyjake/ssh-config/compare/v5.3.0...v5.3.1) (2026-11-20)


### Bug Fixes

* stringify preserves trailing comments and escapes quotes ([#126](https://github.com/cyjake/ssh-config/issues/126)) ([f65a6b6](https://github.com/cyjake/ssh-config/commit/f65a6b6ecddf88acaee74efffc8cb12c4df08887))

## [5.3.0](https://github.com/cyjake/ssh-config/compare/v5.2.1...v5.3.0) (2026-09-11)


### Features

* tokenize Include directives with multiple paths ([#121](https://github.com/cyjake/ssh-config/issues/121)) ([8b774d7](https://github.com/cyjake/ssh-config/commit/8b774d79d1b1401484a3abc0b6eb7cd264ca7c40))

## [5.2.1](https://github.com/cyjake/ssh-config/compare/v5.2.0...v5.2.1) (2026-08-09)


### Bug Fixes

* preserve KnownHostsCommand arguments ([#113](https://github.com/cyjake/ssh-config/issues/113)) ([4282276](https://github.com/cyjake/ssh-config/commit/4282276dd0bc187dab66c8f872c910fa0adc2672))

5.2.0 / 2026-07-03
==================

## What's Changed
* Embed sources in generated source maps by @cyjake in https://github.com/cyjake/ssh-config/pull/109
* Add option to skip Match exec evaluation by @cyjake in https://github.com/cyjake/ssh-config/pull/108
* chore: use public repository metadata by @jakerated-r in https://github.com/cyjake/ssh-config/pull/110

## New Contributors
* @jakerated-r made their first contribution in https://github.com/cyjake/ssh-config/pull/110

**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v5.1.0...v5.2.0

5.1.0 / 2026-02-26
==================

## What's Changed
* feat: support deno by @cyjake in https://github.com/cyjake/ssh-config/pull/98
* fix: add missing export of LineType.EMPTY by @KnorpelSenf in https://github.com/cyjake/ssh-config/pull/100
* docs: describe all symbols via TSDoc by @KnorpelSenf in https://github.com/cyjake/ssh-config/pull/101
* chore(ci): publish from GitHub to JSR by @KnorpelSenf in https://github.com/cyjake/ssh-config/pull/99
* docs: add shields for JSR and Deno CI by @KnorpelSenf in https://github.com/cyjake/ssh-config/pull/102
* feat: support Buffer input for parse function by @cyjake in https://github.com/cyjake/ssh-config/pull/104
* feat: add ignoreCase option to compute() for case-insensitive directive matching by @cyjake in https://github.com/cyjake/ssh-config/pull/105


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v5.0.4...v5.1.0

5.0.4 / 2025-11-16
==================

## What's Changed
* fix: do not crash on empty config files by @KnorpelSenf in https://github.com/cyjake/ssh-config/pull/95
* refactor: improve TypeScript build configuration by @cyjake in https://github.com/cyjake/ssh-config/pull/96
* Ci/trusted npm publish by @cyjake in https://github.com/cyjake/ssh-config/pull/97

## New Contributors
* @KnorpelSenf made their first contribution in https://github.com/cyjake/ssh-config/pull/95

**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v5.0.3...v5.0.4

5.0.3 / 2025-02-05
==================

## What's Changed
* fix: preserve quotations when compute by @cyjake in https://github.com/cyjake/ssh-config/pull/92


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v5.0.2...v5.0.3

5.0.2 / 2025-01-13
==================

## What's Changed
* fix: format forward commands directly when .compute() by @cyjake in https://github.com/cyjake/ssh-config/pull/90


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v5.0.1...v5.0.2

5.0.1 / 2024-11-14
==================

## What's Changed
* fix: Wrong typings for compute method by @cyjake in https://github.com/cyjake/ssh-config/pull/87


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v5.0.0...v5.0.1

5.0.0 / 2024-08-09
==================

## What's Changed
* fix: reserve quotation marks when handling multiple values by @cyjake in https://github.com/cyjake/ssh-config/pull/85


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.4.4...v5.0.0

4.4.4 / 2024-05-09
==================

## What's Changed
* fix: trailing comments, to be or not to be? by @cyjake in https://github.com/cyjake/ssh-config/pull/80
* fix: determine dns lookup result with status code by @cyjake in https://github.com/cyjake/ssh-config/pull/82
* fix: canonicalized hostname should not contain glob pattern by @cyjake in https://github.com/cyjake/ssh-config/pull/83


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.4.3...v4.4.4

4.4.3 / 2024-04-09
==================

## What's Changed
* fix: os.userInfo() might throw SystemError if homedir isn't available by @cyjake in https://github.com/cyjake/ssh-config/pull/78


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.4.2...v4.4.3

4.4.2 / 2024-02-20
==================

## What's Changed
* fix: directives with trailing comments by @cyjake in https://github.com/cyjake/ssh-config/pull/76
* fix: match criteria with = separator by @cyjake in https://github.com/cyjake/ssh-config/pull/75


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.4.1...v4.4.2

4.4.1 / 2023-10-02
==================

## What's Changed
* remove console.log statement by @khaledez in https://github.com/cyjake/ssh-config/pull/72

## New Contributors
* @khaledez made their first contribution in https://github.com/cyjake/ssh-config/pull/72

**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.4.0...v4.4.1

4.4.0 / 2023-09-04
==================

## What's Changed
* Export public interface by @BenjaminGrayNp1 in https://github.com/cyjake/ssh-config/pull/70
* fix: do another pass if host canonicalization is enabled by @cyjake in https://github.com/cyjake/ssh-config/pull/71


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.3.0...v4.4.0

4.3.0 / 2023-08-08
==================

## What's Changed
* test: .compute({ Host, User }) by @cyjake in https://github.com/cyjake/ssh-config/pull/67
* Improve TypeScript by @matthew-e-brown in https://github.com/cyjake/ssh-config/pull/66
* Improve support for obscure ssh_config(5) rules by @BenjaminGrayNp1 in https://github.com/cyjake/ssh-config/pull/68

## New Contributors
* @matthew-e-brown made their first contribution in https://github.com/cyjake/ssh-config/pull/66
* @BenjaminGrayNp1 made their first contribution in https://github.com/cyjake/ssh-config/pull/68

**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.2.1...v4.3.0

4.2.1 / 2023-02-01
==================

## What's Changed
* fix: not matched sections should not present in compute result by @cyjake in https://github.com/cyjake/ssh-config/pull/63


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.2.0...v4.2.1

4.2.0 / 2023-01-04
==================

## What's Changed
* feat: parse Match criteria into an object by @cyjake in https://github.com/cyjake/ssh-config/pull/59
* refactor: migrate to typescript by @cyjake in https://github.com/cyjake/ssh-config/pull/60


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.1.6...v4.2.0

4.1.6 / 2022-06-30
==================

## What's Changed
* Allow to remove section by function by @colas31 in https://github.com/cyjake/ssh-config/pull/57

## New Contributors
* @colas31 made their first contribution in https://github.com/cyjake/ssh-config/pull/57

**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.1.5...v4.1.6

4.1.5 / 2022-06-05
==================

## What's Changed
* docs: config.push(...config)

**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.1.4...v4.1.5

4.1.4 / 2022-04-02
==================

## What's Changed
* fix: declaration of sshConfig.find() by @cyjake in https://github.com/cyjake/ssh-config/pull/55


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.1.3...v4.1.4

4.1.3 / 2022-03-11
==================

## What's Changed
* fix: IdentityAgent should be quoted if necessary by @cyjake in https://github.com/cyjake/ssh-config/pull/52


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.1.2...v4.1.3

4.1.2 / 2022-01-20
==================

## What's Changed
* docs: types field in package.json by @cyjake in https://github.com/cyjake/ssh-config/pull/50


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.1.1...v4.1.2

4.1.1 / 2021-10-21
==================

## What's Changed
* docs: `.prepend` and type definitions by @cyjake in https://github.com/cyjake/ssh-config/pull/47
* fix: improper parsing of ProxyCommand with quotation marks by @tanhakabir in https://github.com/cyjake/ssh-config/pull/48


**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.1.0...v4.1.1

4.1.0 / 2021-10-20
==================

## What's Changed
* test: switching to github actions by @cyjake in https://github.com/cyjake/ssh-config/pull/44
* feat: add prepend function to prepend options onto config by @tanhakabir in https://github.com/cyjake/ssh-config/pull/45
* build: switch to codecov by @cyjake in https://github.com/cyjake/ssh-config/pull/46

## New Contributors
* @tanhakabir made her first contribution in https://github.com/cyjake/ssh-config/pull/45

**Full Changelog**: https://github.com/cyjake/ssh-config/compare/v4.0.6...v4.1.0

4.0.6 / 2021-05-11
==================

 * fix: IdentityFile parameter value should be quoted if contains space


4.0.5 / 2021-01-08
==================

 * fix: multiple LocalForward values should be formartted into multiple lines


4.0.4 / 2020-09-01
==================

 * fix: should not quote directives like LocalForward (#38)


4.0.3 / 2020-08-24
==================

 * fix: quote values that contain white spaces (36)


4.0.2 / 2020-02-09
==================

 * fix: 'compute' fails when hosts contain regex chars #34 @roblourens


4.0.1 / 2020-02-01
==================

 * Fix: parsing `Host` values with trailing spaces


4.0.0 / 2020-01-09
==================

 * Fix: allow forwarding directives (and `CertificateFile`) to have multiple values (#30)


3.0.1 / 2020-01-07
==================

 * Fix: append new section to empty config (#27)


3.0.0 / 2019-12-12
==================

 * Breaking: prefer to separate sections with `\n\n` (#23, #24)
 * Breaking: drop `SSHConfig.find()`, please use `SSHConfig.prototype.find()` instead


2.0.0 / 2019-10-08
==================

 * Breaking: parse `Host` values as an Array to hold multiple patterns
 * Breaking: an extra line break will always be added when `.append()`ing config
 * Fix: `Host` can contain spaces if quoted with double quotes
 * Fix: quoted values can contain double quotes once they are escaped with backslash
 * Fix: escape + when converting patterns to regexp
 * Fix: parameter/value pairs separated with tab charactor


1.1.6 / 2019-04-02
==================

 * Fix: appending to empty config


1.1.5 / 2018-12-06
==================

 * Fix: auto insert newline when `.append()`ing existing config without trailing newlines. #15


1.1.3 / 2017-09-25
==================

 * Fix: appended config shall comply with existing style, otherwhise default to two spaces. Also an extra linebreak is added after the last line.


1.1.2 / 2017-09-22
==================

 * Fix: nagate patterns shall be matched first and fail early


1.1.1 / 2017-09-13
==================

 * Fix: values of `IdentityFile` will now be quoted if contain space.
 * Fix: quoted values will have their double quotations stripped while parsed, which is a slightly breaking behavior but I think a patch version will just be fine.


1.1.0 / 2017-09-07
==================

 * New: `config.append({ Host: '*' })`

Allow appending sections via `config.append({ ... })` method. Closes #12.


1.0.1 / 2017-02-06
==================

 * Fix: trim spaces at value beginning and endding
 * Fix: make example east more compact


1.0.0 / 2016-05-05
==================

 * Fix: updated readme to be reflect 1.x changes
 * Breaking: parse into a simple ast

This is a breaking change. The parse result is now a subclass of Array instead of vanila Object.


0.2.1 / 2015-11-17
==================

 * Fix: code style and one more test case
 * Merge pull request #7 from petemill/fix-leading-newline
 * Only add a newline between sections if there are previous lines. Fixes https://github.com/dotnil/ssh-config/issues/6


0.2.0 / 2015-07-07
==================

 * Added converage with istanbul
 * Added .append, .find, and .remove; fixes #4
 * Added documentations about said methods
 * Added badges about npm downloads, version, and build status
 * Added .travis.yml
 * Implemented .query and support pattern matching (poorly)


0.1.0 / 2015-01-12
==================

 * Init repo
 * Implemented `.parse` and `.stringify`
