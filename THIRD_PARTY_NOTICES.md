# Third-party notices

Parts of this plugin are adapted from `@dougen/dsh-deepseek-usage` 0.24.0
(https://github.com/dougen/dsh-deepseek-usage), used under the MIT License:

- `pricing.js` — provider token price snapshots and peak/off-peak schedule helpers.
- `accounts.js` — provider capability table, account response parsers, and HTTP reader.

The upstream license accompanies these files as `THIRD_PARTY_LICENSE.txt`.
The DeepSeek account path, multi-provider orchestration, sidebar balance card,
left-sidebar entry, and details panel in this package were written for this plugin.
Price values are snapshots per million tokens and should be checked against provider billing pages when in doubt.
