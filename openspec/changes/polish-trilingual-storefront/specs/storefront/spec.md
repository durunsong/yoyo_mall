## ADDED Requirements
### Requirement: Published multilingual discovery
The storefront SHALL retain the active locale, expose approved search and sitemap content, and isolate private state from public caches.
#### Scenario: Visit a localized storefront
- **WHEN** a shopper opens a published locale
- **THEN** internal banners, hot searches and reciprocal sitemap links reflect that locale and public updates invalidate cached content.
### Requirement: Demo quality
The demo SHALL include selectable localized variants, personal care, a limited sale selection and coupon copy without untranslated required fields.
#### Scenario: Repeat data preparation
- **WHEN** the same demo update runs twice
- **THEN** no inventory is duplicated and both target inventories remain fully published.
