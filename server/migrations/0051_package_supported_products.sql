ALTER TABLE packages ADD
  [supports_windows10] bit NOT NULL CONSTRAINT [packages_supports_windows10_default] DEFAULT 1,
  [supports_windows11] bit NOT NULL CONSTRAINT [packages_supports_windows11_default] DEFAULT 1;
GO
ALTER TABLE packages ADD CONSTRAINT [packages_supported_products_check] CHECK ([supports_windows10] = 1 OR [supports_windows11] = 1);
GO
