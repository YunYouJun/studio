# Third-party notices

## Table-VideoSOP

The [Studio video production playbook](docs/product/video-production-playbook.md),
[production template](docs/templates/video-production.md), and related additions to the
`studio-video-shotcraft`, `studio-campaign-video`, and `studio-campaign-distribution` skills
adapt text and workflow methods from **一只桌子 (Table)**,
[Table-VideoSOP](https://github.com/duoduoler-ops/Table-VideoSOP), initially reviewed at
[commit b0f61e234e911691b8685512bd0c443dd1900a77](https://github.com/duoduoler-ops/Table-VideoSOP/tree/b0f61e234e911691b8685512bd0c443dd1900a77)
on 2026-09-26 and synced through
[commit 4968fe4e33b3bb52f31a3d5cbff0bab570a4eb80](https://github.com/duoduoler-ops/Table-VideoSOP/tree/4968fe4e33b3bb52f31a3d5cbff0bab570a4eb80)
on 2026-11-26.

The creator style initialization in `DESIGN.md` and
`docs/product/video-style-initialization.md` additionally references the initialization
and DESIGN guidance at [commit a51fea1c8a1e6b9b0a5d1d42491fd58978816dd0](https://github.com/duoduoler-ops/Table-VideoSOP/tree/a51fea1c8a1e6b9b0a5d1d42491fd58978816dd0),
reviewed on 2026-09-29, under the same CC BY 4.0 terms. It adapts the process to Studio's
existing skills and uses the creator's own identity. The `/style` page links to a pinned
YunYouJun/yun character reference under that repository's separate CC BY-NC-SA 4.0 terms;
the reference is not included in Git and is not a Table-VideoSOP asset. The subsequent
Q-version candidate was generated from this identity reference using the built-in
image generation tool. Generated media and the original reference are kept outside Git;
its source identity and separate license remain documented in `DESIGN.md`.

The upstream text, templates, prompts and written examples are licensed under
[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)
([upstream license](https://github.com/duoduoler-ops/Table-VideoSOP/blob/b0f61e234e911691b8685512bd0c443dd1900a77/LICENSE)).
Changes were made: the templates were condensed into Studio's existing Brief/storyboard,
handoff and retrospective flow; storage and approval responsibilities remain in Studio;
renderer choices and existing authorizations are preserved; default parallel execution
and fixed motion thresholds were not adopted. The adaptation does not imply endorsement.

In addition, [scripts/video/stillness.mjs](scripts/video/stillness.mjs) and [scripts/video/motion-kit.mjs](scripts/video/motion-kit.mjs) are adapted from the MIT-licensed upstream files `scripts/stillness.mjs` and `assets/motion/production-core/{timing,motion-kit}.cjs` ([LICENSE-CODE](https://github.com/duoduoler-ops/Table-VideoSOP/blob/4968fe4e33b3bb52f31a3d5cbff0bab570a4eb80/LICENSE-CODE)). Upstream `assets/` cover images, screenshots and character assets remain reserved by their author and are excluded.

MIT License (Table-VideoSOP code portions):

Copyright (c) 2026 一只桌子 / table-video contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Inspira UI

The Studio homepage includes an adapted version of Inspira UI's Interactive Grid Pattern.

MIT License

Copyright (c) 2024-2026 rahulv.dev

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
