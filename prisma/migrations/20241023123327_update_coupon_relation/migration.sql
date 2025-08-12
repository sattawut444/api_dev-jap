-- CreateTable
CREATE TABLE `airports` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name_en` VARCHAR(255) NULL,
    `name_th` VARCHAR(255) NULL,
    `code` VARCHAR(255) NULL,
    `country_en` VARCHAR(255) NULL,
    `country_th` VARCHAR(255) NULL,
    `status` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `amphur` (
    `amphur_id` INTEGER NOT NULL,
    `province_id` INTEGER NULL,
    `name` VARCHAR(200) NULL,
    `name_en` VARCHAR(200) NULL,
    `is_status` TINYINT NULL DEFAULT 1,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    INDEX `idx`(`province_id`, `is_status`),
    PRIMARY KEY (`amphur_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `arl_apn` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `arl_operators_id` INTEGER NULL,
    `ios_apn_type` VARCHAR(255) NULL,
    `ios_apn_value` VARCHAR(255) NULL,
    `android_apn_type` VARCHAR(255) NULL,
    `android_apn_value` VARCHAR(255) NULL,
    `create_at` DATETIME(0) NULL,
    `update_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `arl_countries` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `arl_operators_id` INTEGER NULL,
    `country_code` VARCHAR(255) NULL,
    `title` VARCHAR(255) NULL,
    `image` TEXT NULL,
    `create_at` DATETIME(0) NULL,
    `update_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `arl_coverages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `arl_operators_id` INTEGER NULL,
    `name` VARCHAR(255) NULL,
    `create_at` DATETIME(0) NULL,
    `update_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `arl_devices` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `model` VARCHAR(255) NULL,
    `os` VARCHAR(255) NULL,
    `brand` VARCHAR(255) NULL,
    `name` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `arl_networks` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `arl_coverages_id` INTEGER NULL,
    `name` VARCHAR(255) NULL,
    `types` VARCHAR(255) NULL,
    `create_at` DATETIME(0) NULL,
    `update_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `arl_operators` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `api_id` INTEGER NULL,
    `arl_product_type_id` INTEGER NULL,
    `style` VARCHAR(255) NULL,
    `gradient_start` VARCHAR(255) NULL,
    `gradient_end` VARCHAR(255) NULL,
    `type` VARCHAR(255) NULL,
    `is_prepaid` BOOLEAN NULL,
    `title` VARCHAR(255) NULL,
    `esim_type` VARCHAR(255) NULL,
    `warning` VARCHAR(255) NULL,
    `apn_type` VARCHAR(255) NULL,
    `apn_value` VARCHAR(255) NULL,
    `is_roaming` VARCHAR(255) NULL,
    `info` VARCHAR(255) NULL,
    `image` VARCHAR(255) NULL,
    `plan_type` VARCHAR(255) NULL,
    `activation_policy` VARCHAR(255) NULL,
    `is_kyc_verify` BOOLEAN NULL,
    `rechargeability` BOOLEAN NULL,
    `other_info` VARCHAR(255) NULL,
    `status` INTEGER NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `arl_order_esim` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_sim_id` INTEGER NULL,
    `sim_id` INTEGER NULL,
    `order_traveler_id` INTEGER NULL,
    `iccid` VARCHAR(255) NULL,
    `order_code` VARCHAR(255) NULL,
    `codes` VARCHAR(255) NULL,
    `package_id` VARCHAR(255) NULL,
    `quantity` INTEGER NULL,
    `types` VARCHAR(255) NULL,
    `esim_type` VARCHAR(255) NULL,
    `qrcode` VARCHAR(255) NULL,
    `qrcode_url` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `arl_packages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `arl_operators_id` INTEGER NULL,
    `pk_id` VARCHAR(255) NULL,
    `type` VARCHAR(255) NULL,
    `price` FLOAT NULL,
    `amount` INTEGER NULL,
    `day` INTEGER NULL,
    `is_unlimited` BOOLEAN NULL,
    `title` VARCHAR(255) NULL,
    `data` VARCHAR(255) NULL,
    `short_info` VARCHAR(255) NULL,
    `qr_installation` TEXT NULL,
    `manual_installation` TEXT NULL,
    `voice` VARCHAR(255) NULL,
    `text` VARCHAR(255) NULL,
    `net_price` FLOAT NULL,
    `create_at` DATETIME(0) NULL,
    `update_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `arl_product_type` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(255) NULL,
    `country_code` VARCHAR(255) NULL,
    `title` VARCHAR(255) NULL,
    `image` VARCHAR(255) NULL,
    `create_at` DATETIME(0) NULL,
    `update_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attribute_trip` (
    `attribute_trip_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`attribute_trip_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `banks` (
    `banks_id` INTEGER NOT NULL AUTO_INCREMENT,
    `bank_name_th` VARCHAR(255) NOT NULL,
    `bank_name_en` VARCHAR(255) NOT NULL,
    `bank_code` VARCHAR(10) NOT NULL,
    `note` TEXT NULL,
    `created_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`banks_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `banner_images_attraction` (
    `banner_images_attraction_id` INTEGER NOT NULL AUTO_INCREMENT,
    `image` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`banner_images_attraction_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `banner_images_home` (
    `banner_images_home_id` INTEGER NOT NULL AUTO_INCREMENT,
    `image` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`banner_images_home_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `banner_images_travel` (
    `banner_images_travel_id` INTEGER NOT NULL AUTO_INCREMENT,
    `image` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`banner_images_travel_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `banner_images_travel_trainticket` (
    `banner_images_travel_trainticket_id` INTEGER NOT NULL AUTO_INCREMENT,
    `image` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`banner_images_travel_trainticket_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `banner_images_tripplanner1` (
    `banner_images_tripplanner1_id` INTEGER NOT NULL AUTO_INCREMENT,
    `image` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`banner_images_tripplanner1_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `banner_images_tripplanner2` (
    `banner_images_tripplanner2_id` INTEGER NOT NULL AUTO_INCREMENT,
    `image` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`banner_images_tripplanner2_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `banner_images_tripplanner3` (
    `banner_images_tripplanner3_id` INTEGER NOT NULL AUTO_INCREMENT,
    `image` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`banner_images_tripplanner3_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `basket_order` (
    `basket_order_id` INTEGER NOT NULL AUTO_INCREMENT,
    `basket_product_id` INTEGER NULL,
    `prefix` INTEGER NOT NULL,
    `firstname` VARCHAR(255) NULL,
    `lastname` VARCHAR(255) NULL,
    `phone_number` VARCHAR(10) NULL,
    `email` VARCHAR(255) NULL,
    `address` TEXT NULL,
    `district_id` INTEGER NULL,
    `amphur_id` INTEGER NULL,
    `province_id` INTEGER NULL,
    `country_id` INTEGER NULL,
    `postal_code` INTEGER NULL,
    `tracking` TEXT NULL,
    `price` DECIMAL(10, 2) NULL DEFAULT 0.00,
    `vat_price` DECIMAL(10, 2) NULL DEFAULT 0.00,
    `sum_price` DECIMAL(10, 2) NULL DEFAULT 0.00,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`basket_order_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `basket_order_traveler` (
    `basket_order_traveler_id` INTEGER NOT NULL AUTO_INCREMENT,
    `basket_product_type_id` INTEGER NULL,
    `type` VARCHAR(255) NULL,
    `prefix` INTEGER NULL,
    `firstname` VARCHAR(255) NULL,
    `lastname` VARCHAR(255) NULL,
    `gender` VARCHAR(255) NULL,
    `birthday` DATE NULL,
    `day_use` DATE NULL,
    `time_use` VARCHAR(255) NULL,
    `day_departure` DATE NULL,
    `passport` VARCHAR(255) NULL,
    `address` INTEGER NULL,
    `district_id` INTEGER NULL,
    `amphur_id` INTEGER NULL,
    `province_id` INTEGER NULL,
    `country_id` INTEGER NULL,
    `postal_code` INTEGER NULL,
    `nationality_of_passport_holder` TEXT NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`basket_order_traveler_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `basket_product` (
    `basket_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NULL,
    `product_id` INTEGER NULL,
    `from_id` INTEGER NULL,
    `status_check_can_be_booking` INTEGER NULL,
    `package_product_id` INTEGER NULL,
    `trip_planner_id` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`basket_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `basket_product_type` (
    `basket_product_type_id` INTEGER NOT NULL AUTO_INCREMENT,
    `basket_product_id` INTEGER NULL,
    `type_product_id` INTEGER NULL,
    `product_plan_id` INTEGER NULL,
    `list_package_product_id` INTEGER NULL,
    `count` INTEGER NULL DEFAULT 0,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`basket_product_type_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `basket_trip_planner` (
    `basket_trip_planner_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `user_id` INTEGER NULL,
    `highlights` TEXT NULL,
    `detail` TEXT NULL,
    `number_count` INTEGER NULL,
    `budget` INTEGER NULL,
    `number_child` INTEGER NULL,
    `number_adult` INTEGER NULL,
    `map_image` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`basket_trip_planner_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `basket_trip_planner_list` (
    `basket_trip_planner_list_id` INTEGER NOT NULL AUTO_INCREMENT,
    `basket_trip_planner_id` INTEGER NULL,
    `day` INTEGER NULL,
    `province_trip_id` INTEGER NULL,
    `start_date` DATE NULL,
    `end_date` DATE NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`basket_trip_planner_list_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `basket_trip_planner_list_detail` (
    `basket_trip_planner_list_detail_id` INTEGER NOT NULL AUTO_INCREMENT,
    `basket_trip_planner_id` INTEGER NULL,
    `basket_trip_planner_list_id` INTEGER NULL,
    `day` INTEGER NULL,
    `hotel_trip_id` INTEGER NULL,
    `hotel_start_time` TIME(0) NULL,
    `hotel_end_time` TIME(0) NULL,
    `tourism_trip_id` INTEGER NULL,
    `tourism_trip_start_time` TIME(0) NULL,
    `tourism_trip_end_time` TIME(0) NULL,
    `transport_trip_id` INTEGER NULL,
    `transport_trip_start_time` TIME(0) NULL,
    `transport_trip_end_time` TIME(0) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`basket_trip_planner_list_detail_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `basket_trip_planner_product` (
    `basket_trip_planner_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `basket_trip_planner_id` INTEGER NULL,
    `basket_trip_planner_list_id` INTEGER NULL,
    `products_id` INTEGER NULL,
    `products_plans_id` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`basket_trip_planner_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `basket_trip_planner_product_other` (
    `basket_trip_planner_product_other_id` INTEGER NOT NULL AUTO_INCREMENT,
    `basket_trip_planner_id` INTEGER NULL,
    `products_id` INTEGER NULL,
    `products_plans_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`basket_trip_planner_product_other_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `city_trip` (
    `city_trip_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `province_trip_id` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`city_trip_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `country` (
    `country_id` INTEGER NOT NULL AUTO_INCREMENT,
    `country_code` CHAR(3) NULL,
    `country_name` VARCHAR(200) NULL,
    `country_image` TEXT NULL,
    `country_image450` TEXT NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `is_status` TINYINT NULL DEFAULT 1,

    INDEX `idx`(`is_status`),
    PRIMARY KEY (`country_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `coupons` (
    `coupons_id` INTEGER NOT NULL AUTO_INCREMENT,
    `coupon_name` TEXT NULL,
    `discount_type` INTEGER NULL,
    `discount_amount` INTEGER NULL,
    `coupon_start_date` DATE NULL,
    `coupon_start_time` TIME(0) NULL,
    `coupon_end_date` DATE NULL,
    `coupon_end_time` TIME(0) NULL,
    `limit_per_coupon` INTEGER NULL,
    `limit_per_person` INTEGER NULL DEFAULT 0,
    `limit_product` INTEGER NULL,
    `remaining_coupons` INTEGER NULL DEFAULT 0,
    `maximum_order` INTEGER NULL,
    `minimum_order` INTEGER NULL,
    `detail` TEXT NULL,
    `status_checkbox` VARCHAR(255) NULL,
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`coupons_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `coupons_group_product` (
    `coupons_group_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `coupons_id` INTEGER NULL,
    `group_product_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`coupons_group_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `coupons_group_product_no` (
    `coupons_group_product_no_id` INTEGER NOT NULL AUTO_INCREMENT,
    `coupons_id` INTEGER NULL,
    `group_product_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`coupons_group_product_no_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `coupons_products` (
    `coupons_products_id` INTEGER NOT NULL AUTO_INCREMENT,
    `coupons_id` INTEGER NULL,
    `list_products_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`coupons_products_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `coupons_products_no` (
    `coupons_products_no_id` INTEGER NOT NULL AUTO_INCREMENT,
    `coupons_id` INTEGER NULL,
    `list_products_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`coupons_products_no_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `currency` (
    `currency_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `price_default` DECIMAL(10, 4) NULL DEFAULT 0.0000,
    `price` DECIMAL(10, 4) NOT NULL DEFAULT 0.0000,
    `status` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`currency_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `currency_new` (
    `currency_name_id` INTEGER NOT NULL AUTO_INCREMENT,
    `product_name` VARCHAR(255) NULL,
    `price_jpy_default` DECIMAL(10, 4) NULL DEFAULT 0.0000,
    `price_thb_default` INTEGER NULL,
    `product_commission` DECIMAL(10, 4) NULL,
    `product_price_jpy` DECIMAL(10, 4) NULL,
    `product_price_thb` INTEGER NULL,
    `product_quantity` DECIMAL(10, 4) NULL,
    `fee` INTEGER NULL,
    `status` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`currency_name_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `currency_uob` (
    `currency_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `price_default` DECIMAL(10, 4) NULL DEFAULT 0.0000,
    `price_thb` DECIMAL(10, 4) NULL,
    `status` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`currency_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `district` (
    `district_id` INTEGER NOT NULL,
    `amphur_id` INTEGER NULL,
    `name` VARCHAR(200) NULL,
    `name_en` VARCHAR(200) NULL,
    `is_status` TINYINT NULL DEFAULT 1,
    `created_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `deleted_at` DATETIME(0) NULL,

    INDEX `idx`(`amphur_id`, `is_status`),
    PRIMARY KEY (`district_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `favorite_products` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NULL,
    `product_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `form_product` (
    `form_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `type1` INTEGER NOT NULL DEFAULT 0,
    `type2` INTEGER NOT NULL DEFAULT 0,
    `type3` INTEGER NOT NULL DEFAULT 0,
    `type4` INTEGER NOT NULL DEFAULT 0,
    `type5` INTEGER NOT NULL DEFAULT 0,
    `type6` INTEGER NOT NULL DEFAULT 0,
    `type7` INTEGER NULL DEFAULT 0,
    `type8` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`form_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `group_product` (
    `group_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `discount` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`group_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `homepage_products_reviews` (
    `homepage_products_reviews_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_reviews_id` INTEGER NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`homepage_products_reviews_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `homepage_promotions` (
    `homepage_promotions_id` INTEGER NOT NULL AUTO_INCREMENT,
    `image` VARCHAR(255) NULL,
    `link` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`homepage_promotions_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `homepage_videos_reviews` (
    `homepage_videos_reviews_id` INTEGER NOT NULL AUTO_INCREMENT,
    `tiktok_id` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`homepage_videos_reviews_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hotel_trip` (
    `hotel_trip_id` INTEGER NOT NULL AUTO_INCREMENT,
    `hotel_name` VARCHAR(255) NULL,
    `city_trip_id` INTEGER NULL,
    `latitude` DECIMAL(10, 7) NOT NULL DEFAULT 0.0000000,
    `longitude` DECIMAL(10, 7) NOT NULL DEFAULT 0.0000000,
    `image_path` TEXT NULL,
    `detail` TEXT NULL,
    `check_in_time` TIME(0) NULL,
    `check_out_time` TIME(0) NULL,
    `price_start` INTEGER NULL DEFAULT 0,
    `price_end` INTEGER NOT NULL DEFAULT 0,
    `cancellation_policy` TEXT NULL,
    `is_status` INTEGER NOT NULL DEFAULT 1,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`hotel_trip_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `jtr` (
    `jtr_id` INTEGER NOT NULL AUTO_INCREMENT,
    `product_no` INTEGER NULL,
    `product_name` TEXT NULL,
    `status` INTEGER NOT NULL DEFAULT 1,
    `status_addproduct` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`jtr_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `linktivity` (
    `linktivity_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_api` TEXT NOT NULL,
    `status` VARCHAR(255) NULL,
    `title` VARCHAR(255) NOT NULL,
    `supplier_id` VARCHAR(255) NOT NULL,
    `supplier_name` VARCHAR(255) NOT NULL,
    `status_addproduct` INTEGER NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`linktivity_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `linktivity_cancel_policies` (
    `linktivity_cancel_policies_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `linktivity_id` INTEGER NULL,
    `title` VARCHAR(255) NULL,
    `description` VARCHAR(255) NULL,
    `code` TEXT NULL,
    `charge_type` VARCHAR(255) NULL,
    `timing_type` VARCHAR(255) NULL,
    `days` VARCHAR(255) NULL,
    `seconds` VARCHAR(255) NULL,
    `forward_apply` VARCHAR(255) NULL,
    `fee` VARCHAR(255) NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`linktivity_cancel_policies_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `linktivity_plans` (
    `linktivity_plans_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `linktivity_id` BIGINT UNSIGNED NULL,
    `id` VARCHAR(255) NULL,
    `title` VARCHAR(255) NULL,
    `confirmation_type` VARCHAR(255) NOT NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`linktivity_plans_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `linktivity_plans_closed_dates` (
    `linktivity_plans_closed_dates_id` INTEGER NOT NULL AUTO_INCREMENT,
    `linktivity_id` INTEGER NULL,
    `linktivity_plans_id` INTEGER NULL,
    `date` DATE NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`linktivity_plans_closed_dates_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `linktivity_plans_start_times` (
    `linktivity_plans_start_times_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `linktivity_id` INTEGER NULL,
    `linktivity_plans_id` BIGINT UNSIGNED NULL,
    `id` VARCHAR(255) NOT NULL,
    `time` TEXT NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` VARCHAR(255) NOT NULL,
    `total_days` VARCHAR(255) NOT NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`linktivity_plans_start_times_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `linktivity_price_information_items` (
    `linktivity_price_information_items_id` INTEGER NOT NULL AUTO_INCREMENT,
    `linktivity_id` INTEGER NULL,
    `linktivity_plans_id` INTEGER NULL,
    `id` VARCHAR(255) NULL,
    `name` VARCHAR(255) NULL,
    `original_amount` INTEGER NULL,
    `display_amount` INTEGER NULL,
    `original_net` INTEGER NULL,
    `display_net` INTEGER NULL,
    `start_times_id` TEXT NULL,
    `start_date` DATE NULL,
    `end_date` DATE NULL,
    `required_fields_upon_booking` INTEGER NOT NULL DEFAULT 0,
    `can_be_booking_independ` INTEGER NULL DEFAULT 0,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`linktivity_price_information_items_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `linktivity_price_information_items_available_days` (
    `linktivity_price_information_items_available_days_id` INTEGER NOT NULL AUTO_INCREMENT,
    `linktivity_id` INTEGER NOT NULL,
    `linktivity_price_information_items_id` INTEGER NULL,
    `name` TEXT NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`linktivity_price_information_items_available_days_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `linktivity_price_information_items_closed_dates` (
    `linktivity_price_information_items_closed_dates_id` INTEGER NOT NULL AUTO_INCREMENT,
    `linktivity_id` INTEGER NULL,
    `linktivity_price_information_items_id` INTEGER NULL,
    `date` DATE NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`linktivity_price_information_items_closed_dates_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `list_package_product` (
    `list_package_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `package_product_id` INTEGER NULL,
    `product_id` INTEGER NULL,
    `product_plan_id` INTEGER NULL,
    `count` INTEGER NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`list_package_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `list_products` (
    `list_products_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `products_plans_id` INTEGER NULL,
    `name_product` TEXT NULL,
    `code_products` TEXT NULL,
    `code_products_plans` TEXT NULL,
    `status` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`list_products_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `list_trip_planner_product` (
    `list_trip_planner_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `trip_planner_id` INTEGER NULL,
    `count` INTEGER NULL DEFAULT 0,
    `product_id` INTEGER NULL,
    `product_plan_id` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`list_trip_planner_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_login_2024_05` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `userAgent` VARCHAR(255) NOT NULL,
    `xForwardedFor` VARCHAR(255) NOT NULL,
    `realIp` VARCHAR(255) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_login_2024_06` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `userAgent` VARCHAR(255) NOT NULL,
    `xForwardedFor` VARCHAR(255) NOT NULL,
    `realIp` VARCHAR(255) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_login_2024_07` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `userAgent` VARCHAR(255) NOT NULL,
    `xForwardedFor` VARCHAR(255) NULL,
    `realIp` VARCHAR(255) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_login_2024_08` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `userAgent` VARCHAR(255) NOT NULL,
    `xForwardedFor` VARCHAR(255) NULL,
    `realIp` VARCHAR(255) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_login_2024_09` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `userAgent` VARCHAR(255) NOT NULL,
    `xForwardedFor` VARCHAR(255) NULL,
    `realIp` VARCHAR(255) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_login_2024_10` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `userAgent` VARCHAR(255) NOT NULL,
    `xForwardedFor` VARCHAR(255) NULL,
    `realIp` VARCHAR(255) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_price_2024_04` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NOT NULL,
    `products_plans_id` INTEGER NOT NULL,
    `original_amount` INTEGER NOT NULL,
    `initial_price` DECIMAL(10, 2) NOT NULL,
    `price` DECIMAL(10, 2) NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_price_2024_05` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NOT NULL,
    `products_plans_id` INTEGER NOT NULL,
    `original_amount` INTEGER NOT NULL,
    `initial_price` DECIMAL(10, 2) NOT NULL,
    `price` DECIMAL(10, 2) NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_price_2024_06` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NOT NULL,
    `products_plans_id` INTEGER NOT NULL,
    `original_amount` INTEGER NOT NULL,
    `initial_price` DECIMAL(10, 2) NOT NULL,
    `price` DECIMAL(10, 2) NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_price_2024_07` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NOT NULL,
    `products_plans_id` INTEGER NOT NULL,
    `original_amount` INTEGER NOT NULL,
    `usd_price` INTEGER NULL,
    `initial_price` DECIMAL(10, 2) NOT NULL,
    `price` DECIMAL(10, 2) NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_price_2024_08` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NOT NULL,
    `products_plans_id` INTEGER NOT NULL,
    `original_amount` INTEGER NOT NULL,
    `usd_price` DECIMAL(10, 2) NOT NULL,
    `initial_price` DECIMAL(10, 2) NOT NULL,
    `price` DECIMAL(10, 2) NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_price_2024_09` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NOT NULL,
    `products_plans_id` INTEGER NOT NULL,
    `original_amount` INTEGER NOT NULL,
    `usd_price` DECIMAL(10, 2) NOT NULL,
    `initial_price` DECIMAL(10, 2) NOT NULL,
    `price` DECIMAL(10, 2) NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `log_price_2024_10` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NOT NULL,
    `products_plans_id` INTEGER NOT NULL,
    `original_amount` INTEGER NOT NULL,
    `usd_price` DECIMAL(10, 2) NOT NULL,
    `initial_price` DECIMAL(10, 2) NOT NULL,
    `price` DECIMAL(10, 2) NOT NULL,
    `discount` DECIMAL(10, 2) NOT NULL DEFAULT 0.02,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `main_categories` (
    `main_categories_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `discount` DECIMAL(5, 2) NULL DEFAULT 0.00,
    `created_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`main_categories_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `main_sub_categories0` (
    `main_sub_categories0_id` INTEGER NOT NULL AUTO_INCREMENT,
    `main_categories_id` INTEGER NULL,
    `name` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`main_sub_categories0_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `main_sub_categories1` (
    `main_sub_categories1_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`main_sub_categories1_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `main_sub_categories2` (
    `main_sub_categories2_id` INTEGER NOT NULL AUTO_INCREMENT,
    `main_sub_categories1_id` INTEGER NULL,
    `name` VARCHAR(255) NULL,
    `discount` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`main_sub_categories2_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `main_sub_categories3` (
    `main_sub_categories3_id` INTEGER NOT NULL AUTO_INCREMENT,
    `main_sub_categories1_id` INTEGER NULL,
    `name` VARCHAR(255) NULL,
    `discount` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`main_sub_categories3_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `main_sub_categories4` (
    `main_sub_categories4_id` INTEGER NOT NULL AUTO_INCREMENT,
    `main_sub_categories1_id` INTEGER NULL,
    `name` VARCHAR(255) NULL,
    `discount` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`main_sub_categories4_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `migrations` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `migration` VARCHAR(255) NOT NULL,
    `batch` INTEGER NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `model_trip_planner` (
    `model_trip_planner_id` INTEGER NOT NULL AUTO_INCREMENT,
    `province_trip_id` INTEGER NULL,
    `number_count` INTEGER NULL,
    `number_day` INTEGER NULL,
    `budget` INTEGER NULL,
    `number_child` INTEGER NOT NULL DEFAULT 0,
    `number_adult` INTEGER NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`model_trip_planner_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `model_trip_planner_list` (
    `model_trip_planner_list_id` INTEGER NOT NULL AUTO_INCREMENT,
    `model_trip_planner_id` INTEGER NULL,
    `day` INTEGER NULL,
    `hotel_trip_id` INTEGER NULL,
    `hotel_start_time` TIME(0) NULL,
    `hotel_end_time` TIME(0) NULL,
    `tourism_trip_id` INTEGER NULL,
    `tourism_trip_start_time` TIME(0) NULL,
    `tourism_trip_end_time` TIME(0) NULL,
    `transport_trip_id` INTEGER NULL,
    `transport_trip_start_time` TIME(0) NULL,
    `transport_trip_end_time` TIME(0) NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`model_trip_planner_list_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `model_trip_planner_product` (
    `model_trip_planner_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `model_trip_planner_id` INTEGER NULL,
    `products_id` INTEGER NULL,
    `products_plans_id` VARCHAR(255) NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`model_trip_planner_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `model_trip_planner_product_other` (
    `model_trip_planner_product_other_id` INTEGER NOT NULL AUTO_INCREMENT,
    `model_trip_planner_id` INTEGER NULL,
    `products_id` INTEGER NULL,
    `products_plans_id` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`model_trip_planner_product_other_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nearby_places_of_hotel` (
    `nearby_places_of_hotel_id` INTEGER NOT NULL AUTO_INCREMENT,
    `hotel_trip_id` INTEGER NULL,
    `tourism_trip_id` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`nearby_places_of_hotel_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nta` (
    `nta_id` INTEGER NOT NULL AUTO_INCREMENT,
    `id_index` INTEGER NULL,
    `name` TEXT NULL,
    `status_e_ticket` INTEGER NOT NULL DEFAULT 0,
    `status` INTEGER NOT NULL DEFAULT 1,
    `status_addproduct` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`nta_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nta_plans` (
    `nta_plans_id` INTEGER NOT NULL AUTO_INCREMENT,
    `id_index` INTEGER NULL,
    `days` VARCHAR(255) NULL,
    `ordinary_ad` INTEGER NULL,
    `ordinary_ch` INTEGER NULL,
    `green_ad` INTEGER NULL,
    `green_ch` INTEGER NULL,
    `period_start` DATE NULL,
    `period_end` DATE NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`nta_plans_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order` (
    `order_id` INTEGER NOT NULL AUTO_INCREMENT,
    `users_applications_id` INTEGER NULL,
    `number_order` TEXT NULL,
    `code_user` VARCHAR(255) NULL,
    `prefix` INTEGER NULL,
    `firstname` VARCHAR(255) NULL,
    `lastname` VARCHAR(255) NULL,
    `phone_number` VARCHAR(255) NULL,
    `email` VARCHAR(255) NULL,
    `address` TEXT NULL,
    `district_id` INTEGER NULL,
    `amphur_id` INTEGER NULL,
    `province_id` INTEGER NULL,
    `country_id` INTEGER NULL,
    `postal_code` INTEGER NULL,
    `tracking` TEXT NULL,
    `status` INTEGER NULL DEFAULT 0,
    `status_check` INTEGER NOT NULL DEFAULT 0,
    `resp_code` VARCHAR(200) NULL,
    `status_mail` INTEGER NULL DEFAULT 0,
    `channel_code` VARCHAR(255) NULL,
    `price` DECIMAL(10, 2) NULL DEFAULT 0.00,
    `vat_price` DECIMAL(10, 2) NULL DEFAULT 0.00,
    `sum_price` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `coupons_id` INTEGER NULL,
    `status_voucher` INTEGER NOT NULL DEFAULT 0,
    `status_vat` INTEGER NOT NULL DEFAULT 0,
    `count_voucher_sendmail` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`order_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_product` (
    `order_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_id` INTEGER NULL,
    `products_id` INTEGER NULL,
    `products_plans_id` INTEGER NULL,
    `trip_planner_id` INTEGER NULL,
    `adult_count` INTEGER NULL,
    `child_count` INTEGER NULL,
    `products_plans_adult_id` INTEGER NULL,
    `products_plans_child__id` INTEGER NULL,
    `status_download` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`order_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_traveler` (
    `order_traveler_id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_id` INTEGER NULL,
    `order_product_id` INTEGER NULL,
    `products_id` INTEGER NULL,
    `products_plans_id` INTEGER NULL,
    `type` VARCHAR(255) NULL,
    `prefix` VARCHAR(255) NULL,
    `firstname` VARCHAR(255) NULL,
    `lastname` VARCHAR(255) NULL,
    `gender` VARCHAR(255) NULL,
    `birthday` DATE NULL,
    `day_use` DATE NULL,
    `time_use` VARCHAR(255) NULL,
    `day_departure` DATE NULL,
    `passport` VARCHAR(255) NULL,
    `address` TEXT NULL,
    `district_id` INTEGER NULL,
    `amphur_id` INTEGER NULL,
    `province_id` INTEGER NULL,
    `country_id` INTEGER NULL,
    `postal_code` INTEGER NULL,
    `nationality_of_passport_holder` TEXT NULL,
    `price` DECIMAL(10, 2) NULL DEFAULT 0.00,
    `session_id` TEXT NULL,
    `booking_id` TEXT NULL,
    `voucher` TEXT NULL,
    `nta_ticket_no` TEXT NULL,
    `type_nta` TEXT NULL,
    `jtr_order` VARCHAR(255) NULL,
    `jtr_status` INTEGER NOT NULL DEFAULT 0,
    `jtr_url_file` TEXT NULL,
    `status_qrcode` INTEGER NULL DEFAULT 0,
    `status_download` INTEGER NOT NULL DEFAULT 0,
    `path_vouher` TEXT NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`order_traveler_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_trip_planner` (
    `order_trip_planner_id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_id` INTEGER NULL,
    `trip_planner_id` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`order_trip_planner_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_vat_address` (
    `order_vat_address_id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_id` INTEGER NULL,
    `prefix` VARCHAR(255) NULL,
    `firstname` VARCHAR(255) NULL,
    `lastname` VARCHAR(255) NULL,
    `address` TEXT NULL,
    `district_id` INTEGER NULL,
    `amphur_id` INTEGER NULL,
    `province_id` INTEGER NULL,
    `postal_code` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`order_vat_address_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `package_product` (
    `package_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` TEXT NULL,
    `price` DECIMAL(10, 2) NULL DEFAULT 0.00,
    `detail` TEXT NULL,
    `user_id` INTEGER NULL,
    `user_id_edit` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`package_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `package_product_list` (
    `package_product_list_id` INTEGER NOT NULL AUTO_INCREMENT,
    `package_product_id` INTEGER NULL,
    `products_id` INTEGER NULL,
    `products_plans_id` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`package_product_list_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `partner` (
    `partner_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NOT NULL,
    `short_type` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`partner_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `password_reset_tokens` (
    `email` VARCHAR(255) NOT NULL,
    `token` VARCHAR(255) NOT NULL,
    `created_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`email`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `personal_access_tokens` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `tokenable_type` VARCHAR(255) NOT NULL,
    `tokenable_id` BIGINT UNSIGNED NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `token` VARCHAR(64) NOT NULL,
    `abilities` TEXT NULL,
    `last_used_at` TIMESTAMP(0) NULL,
    `expires_at` TIMESTAMP(0) NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    UNIQUE INDEX `personal_access_tokens_token_unique`(`token`),
    INDEX `personal_access_tokens_tokenable_type_tokenable_id_index`(`tokenable_type`, `tokenable_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `phone_verifications` (
    `phone_verifications_id` INTEGER NOT NULL AUTO_INCREMENT,
    `users_applications_id` INTEGER NULL,
    `phone_number` TEXT NULL,
    `OTP` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`phone_verifications_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `popular_products` (
    `popular_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    INDEX `products_id`(`products_id`),
    PRIMARY KEY (`popular_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `postcode` (
    `post_id` INTEGER NOT NULL,
    `postcode` VARCHAR(10) NULL,
    `district_id` INTEGER NULL,
    `is_status` TINYINT NULL DEFAULT 1,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`post_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `prefix` (
    `prefix_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` TEXT NULL,
    `name_en` TEXT NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`prefix_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_cover_img` (
    `product_cover_img_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `url_img` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`product_cover_img_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_type` (
    `product_type_id` INTEGER NOT NULL AUTO_INCREMENT,
    `partner_id` VARCHAR(255) NOT NULL,
    `name_type` VARCHAR(255) NOT NULL,
    `short_type` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`product_type_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products` (
    `products_id` INTEGER NOT NULL AUTO_INCREMENT,
    `id_api` VARCHAR(255) NULL,
    `product_name` VARCHAR(255) NULL,
    `product_params` TEXT NULL,
    `group_product_id` INTEGER NULL,
    `product_type_id` INTEGER NULL,
    `code_products` TEXT NULL,
    `type_form_linktivity` INTEGER NULL,
    `type_form_airalo` INTEGER NULL,
    `promotion_start_date` DATE NULL,
    `promotion_start_time` TIME(0) NULL,
    `promotion_end_date` DATE NULL,
    `promotion_end_time` TIME(0) NULL,
    `desciption_name` TEXT NULL,
    `highlight_name` TEXT NULL,
    `about_us_name` TEXT NULL,
    `special_offer_name` TEXT NULL,
    `voucher_note_name` TEXT NULL,
    `contact_name` TEXT NULL,
    `desciption_name_title` VARCHAR(255) NOT NULL DEFAULT 'รายละเอียดสินค้า',
    `highlight_name_title` VARCHAR(255) NOT NULL DEFAULT 'เส้นทางครอบคลุม',
    `about_us_name_title` VARCHAR(255) NOT NULL DEFAULT 'ขบวนรถไฟที่ใช้งานได้',
    `special_offer_name_title` VARCHAR(255) NOT NULL DEFAULT 'สิทธิพิเศษ',
    `voucher_note_name_title` VARCHAR(255) NOT NULL DEFAULT 'การแลก Voucher',
    `contact_name_title` VARCHAR(255) NOT NULL DEFAULT 'เงื่อนไขเป็นไปตามที่บริษัทกำหนด	',
    `product_return_name_title` VARCHAR(255) NOT NULL DEFAULT 'เงื่อนไขคืนสินค้า	',
    `product_return_policy_name_title` VARCHAR(255) NOT NULL DEFAULT 'เงื่อนไขเปลี่ยนสินค้า',
    `product_return_name` TEXT NULL,
    `product_return_policy_name` TEXT NULL,
    `status` INTEGER NULL DEFAULT 0,
    `promotion_state` INTEGER NOT NULL DEFAULT 0,
    `user_id_created` INTEGER NULL,
    `user_id_update` INTEGER NULL,
    `source` TEXT NULL,
    `status_popular` INTEGER NOT NULL DEFAULT 0,
    `status_confirm` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    INDEX `product_name`(`product_name`(250)),
    PRIMARY KEY (`products_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_about_us` (
    `products_about_us_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `url_img` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_about_us_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_contact` (
    `products_contact_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `url_img` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_contact_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_desciptionimg` (
    `products_desciptionimg_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `url_img` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_desciptionimg_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_highlightimg` (
    `products_highlightimg_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `url_img` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_highlightimg_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_main_categories` (
    `products_main_categories_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `main_categories_id` INTEGER NULL,
    `discount` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_main_categories_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_main_sub_categories1` (
    `products_main_sub_categories1_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `main_sub_categories1_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_main_sub_categories1_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_main_sub_categories2` (
    `products_main_sub_categories2_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `main_sub_categories2_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_main_sub_categories2_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_main_sub_categories3` (
    `products_main_sub_categories3_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `main_sub_categories3_id` INTEGER NOT NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_main_sub_categories3_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_main_sub_categories4` (
    `products_main_sub_categories4_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `main_sub_categories4_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_main_sub_categories4_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_plans` (
    `products_plans_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `linktivity_plans_id` INTEGER NULL,
    `nta_plans_id` INTEGER NULL,
    `airalo_plans_id` VARCHAR(255) NULL,
    `vacay_plans_id` VARCHAR(255) NULL,
    `product_no` INTEGER NULL,
    `day` VARCHAR(255) NULL,
    `name` VARCHAR(255) NULL,
    `original_amount` INTEGER NOT NULL DEFAULT 0,
    `initial_price` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `usd_price` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `price` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `flash_sale_price` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    INDEX `products_id`(`products_id`),
    PRIMARY KEY (`products_plans_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_reviews` (
    `products_reviews_id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NULL,
    `products_id` INTEGER NULL,
    `order_id` INTEGER NULL,
    `scores` INTEGER NOT NULL DEFAULT 0,
    `comment` TEXT NULL,
    `display_name` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`products_reviews_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_reviews_images` (
    `products_reviews_images_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_reviews_id` INTEGER NULL,
    `image` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`products_reviews_images_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_reviews_videos` (
    `products_reviews_videos_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_reviews_id` INTEGER NULL,
    `video` VARCHAR(255) NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`products_reviews_videos_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_special_offer` (
    `products_special_offer_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `url_img` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_special_offer_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_tage` (
    `products_tage_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `tags_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_tage_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products_voucher_note` (
    `products_voucher_note_id` INTEGER NOT NULL AUTO_INCREMENT,
    `products_id` INTEGER NULL,
    `url_img` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`products_voucher_note_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `province` (
    `province_id` INTEGER NOT NULL,
    `region_id` INTEGER NULL,
    `name` VARCHAR(200) NULL,
    `name_en` VARCHAR(200) NULL,
    `is_status` TINYINT NULL DEFAULT 1,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    INDEX `idx`(`region_id`, `is_status`),
    PRIMARY KEY (`province_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `province_trip` (
    `province_trip_id` INTEGER NOT NULL AUTO_INCREMENT,
    `country_id` INTEGER NULL,
    `province_trip_name` VARCHAR(255) NULL,
    `image_path` TEXT NULL,
    `is_status` INTEGER NOT NULL DEFAULT 1,
    `view_check_in` INTEGER NOT NULL DEFAULT 0,
    `status_popular` INTEGER NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`province_trip_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `rate_point` (
    `rate_point_id` INTEGER NOT NULL AUTO_INCREMENT,
    `rate_price` INTEGER NULL DEFAULT 0,
    `mini_withdrawal` INTEGER NULL,
    `max_withdrawal` INTEGER NULL,
    `rate_to_baht` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`rate_point_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `record_point` (
    `record_point_id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NULL,
    `detail` TEXT NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`record_point_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `region_trip` (
    `region_trip_id` INTEGER NOT NULL AUTO_INCREMENT,
    `country_id` INTEGER NULL,
    `name` VARCHAR(255) NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`region_trip_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `region_trip_list` (
    `region_trip_list_id` INTEGER NOT NULL AUTO_INCREMENT,
    `region_trip_id` INTEGER NULL,
    `province_trip_id` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`region_trip_list_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `role` (
    `role_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NOT NULL,
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`role_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sub_type_product` (
    `sub_type_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `type_product_id` INTEGER NULL,
    `name` VARCHAR(255) NULL,
    `created_at` TIMESTAMP(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` TIMESTAMP(0) NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`sub_type_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tags` (
    `tags_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` TEXT NULL,
    `status` INTEGER NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`tags_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tags_hotel_trip` (
    `tags_hotel_trip_id` INTEGER NOT NULL AUTO_INCREMENT,
    `hotel_trip_id` INTEGER NULL,
    `tags_id` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`tags_hotel_trip_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tags_tourism_trip` (
    `tags_tourism_trip_id` INTEGER NOT NULL AUTO_INCREMENT,
    `tourism_trip_id` INTEGER NULL,
    `tags_id` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`tags_tourism_trip_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tourism_trip` (
    `tourism_trip_id` INTEGER NOT NULL AUTO_INCREMENT,
    `city_trip_id` INTEGER NULL,
    `tourism_name` VARCHAR(255) NULL,
    `latitude` DECIMAL(10, 7) NULL DEFAULT 0.0000000,
    `longitude` DECIMAL(10, 7) NULL DEFAULT 0.0000000,
    `detail` TEXT NULL,
    `price` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `minPrice` INTEGER NOT NULL DEFAULT 0,
    `maxPrice` INTEGER NOT NULL DEFAULT 0,
    `image_path` TEXT NULL,
    `image_path_450` TEXT NULL,
    `is_status` INTEGER NOT NULL DEFAULT 1,
    `view_check_in` INTEGER NOT NULL DEFAULT 0,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`tourism_trip_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tourism_trip_product` (
    `tourism_trip_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `tourism_trip_id` INTEGER NULL,
    `list_products_id` INTEGER NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`tourism_trip_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `train_station_trip` (
    `train_station_trip_id` INTEGER NOT NULL AUTO_INCREMENT,
    `travel_type_id` INTEGER NULL,
    `city_trip_id` INTEGER NULL,
    `name` TEXT NULL,
    `latitude` DECIMAL(10, 7) NOT NULL DEFAULT 0.0000000,
    `longitude` DECIMAL(10, 7) NOT NULL DEFAULT 0.0000000,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`train_station_trip_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `transport_trip` (
    `transport_trip_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` TEXT NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`transport_trip_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `travel_type` (
    `travel_type_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`travel_type_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `travelpage_how_to_use` (
    `travelpage_how_to_use_id` INTEGER NOT NULL AUTO_INCREMENT,
    `youtube_src` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`travelpage_how_to_use_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `travelpage_using_reviews` (
    `travelpage_using_reviews_id` INTEGER NOT NULL AUTO_INCREMENT,
    `tiktok_id` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`travelpage_using_reviews_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trip_planner` (
    `trip_planner_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `user_id` INTEGER NULL,
    `highlights` TEXT NULL,
    `detail` TEXT NULL,
    `number_count` INTEGER NULL,
    `budget` INTEGER NULL,
    `number_child` INTEGER NULL,
    `number_adult` INTEGER NULL,
    `img_map` TEXT NULL,
    `for_user_id` INTEGER NULL,
    `for_trip_planner_id` INTEGER NULL,
    `point` INTEGER NOT NULL DEFAULT 0,
    `view` INTEGER NOT NULL DEFAULT 0,
    `status_share` INTEGER NOT NULL DEFAULT 0,
    `status_buy` INTEGER NOT NULL DEFAULT 0,
    `map_image` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`trip_planner_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trip_planner_list` (
    `trip_planner_list_id` INTEGER NOT NULL AUTO_INCREMENT,
    `trip_planner_id` INTEGER NULL,
    `day` INTEGER NULL,
    `province_trip_id` INTEGER NULL,
    `start_date` DATE NULL,
    `end_date` DATE NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`trip_planner_list_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trip_planner_list_detail` (
    `trip_planner_list_detail_id` INTEGER NOT NULL AUTO_INCREMENT,
    `trip_planner_id` INTEGER NULL,
    `trip_planner_list_id` INTEGER NULL,
    `day` INTEGER NULL,
    `hotel_trip_id` INTEGER NULL,
    `hotel_start_time` TIME(0) NULL,
    `hotel_end_time` TIME(0) NULL,
    `tourism_trip_id` INTEGER NULL,
    `tourism_trip_start_time` TIME(0) NULL,
    `tourism_trip_end_time` TIME(0) NULL,
    `status_check_in` INTEGER NOT NULL DEFAULT 0,
    `transport_trip_id` INTEGER NULL,
    `transport_trip_start_time` TIME(0) NULL,
    `transport_trip_end_time` TIME(0) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`trip_planner_list_detail_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trip_planner_product` (
    `trip_planner_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `trip_planner_id` INTEGER NULL,
    `trip_planner_list_id` INTEGER NULL,
    `products_id` INTEGER NULL,
    `products_plans_id` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`trip_planner_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trip_planner_product_other` (
    `trip_planner_product_other_id` INTEGER NOT NULL AUTO_INCREMENT,
    `trip_planner_id` INTEGER NULL,
    `products_id` INTEGER NULL,
    `products_plans_id` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`trip_planner_product_other_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trip_planner_view_log` (
    `trip_planner_view_id` INTEGER NOT NULL AUTO_INCREMENT,
    `trip_planner_id` INTEGER NULL,
    `xForwardedFor` VARCHAR(255) NULL,
    `time_stamp` DATETIME(0) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`trip_planner_view_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `type_product` (
    `type_product_id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`type_product_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_sessions` (
    `user_sessions_id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `session_id` VARCHAR(255) NOT NULL,
    `session_expiration` DATETIME(0) NOT NULL,
    `user_email` VARCHAR(255) NOT NULL,
    `token` TEXT NOT NULL,
    `created_at` DATETIME(0) NOT NULL,
    `updated_at` DATETIME(0) NOT NULL,

    PRIMARY KEY (`user_sessions_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `username` VARCHAR(255) NOT NULL,
    `firstname` VARCHAR(255) NOT NULL,
    `lastname` VARCHAR(255) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `email_verified_at` TIMESTAMP(0) NULL,
    `password` VARCHAR(255) NOT NULL,
    `type` BOOLEAN NOT NULL DEFAULT false,
    `remember_token` VARCHAR(100) NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    UNIQUE INDEX `users_email_unique`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_applications` (
    `users_applications_id` INTEGER NOT NULL AUTO_INCREMENT,
    `users_credentials_id` INTEGER NULL,
    `prefix_id` INTEGER NULL,
    `firstname` VARCHAR(255) NULL,
    `lastname` VARCHAR(255) NULL,
    `email` VARCHAR(255) NULL,
    `status_confirm_email` INTEGER NULL DEFAULT 0,
    `birthday` DATE NULL,
    `tel` VARCHAR(255) NULL,
    `country_id` INTEGER NULL,
    `image` TEXT NULL,
    `status_confirm_phone` INTEGER NULL DEFAULT 0,
    `google_email` VARCHAR(255) NULL,
    `facebook_email` VARCHAR(255) NULL,
    `point` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    UNIQUE INDEX `users_credentials_id`(`users_credentials_id`),
    PRIMARY KEY (`users_applications_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_applications_address` (
    `users_applications_address_id` INTEGER NOT NULL AUTO_INCREMENT,
    `users_applications_id` INTEGER NULL,
    `is_default` INTEGER NOT NULL DEFAULT 0,
    `firstname` VARCHAR(255) NULL,
    `lastname` VARCHAR(255) NULL,
    `address` VARCHAR(255) NULL,
    `province_id` INTEGER NULL,
    `sub_district_id` INTEGER NULL,
    `district_id` INTEGER NULL,
    `postal_code` VARCHAR(255) NULL,
    `tel` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`users_applications_address_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_applications_coupons` (
    `users_applications_coupons_id` INTEGER NOT NULL AUTO_INCREMENT,
    `users_applications_id` INTEGER NULL,
    `coupons_id` INTEGER NULL,
    `used_at` DATETIME(0) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`users_applications_coupons_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_applications_settings` (
    `setting_id` INTEGER NOT NULL AUTO_INCREMENT,
    `users_applications_id` INTEGER NULL,
    `news_promotions_email` INTEGER NOT NULL DEFAULT 0,
    `news_promotions_sms` INTEGER NOT NULL DEFAULT 0,
    `notifications_email` INTEGER NOT NULL DEFAULT 0,
    `notifications_sms` INTEGER NOT NULL DEFAULT 0,
    `notifications_account_email` INTEGER NOT NULL DEFAULT 0,
    `notifications_account_sms` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`setting_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_applications_transfers` (
    `users_applications_transfers_id` INTEGER NOT NULL AUTO_INCREMENT,
    `users_applications_id` INTEGER NULL,
    `full_name` VARCHAR(255) NOT NULL,
    `address` TEXT NOT NULL,
    `bank_name` VARCHAR(100) NOT NULL,
    `account_number` VARCHAR(50) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `created_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`users_applications_transfers_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_applications_travelers` (
    `traveler_id` INTEGER NOT NULL AUTO_INCREMENT,
    `users_applications_id` INTEGER NULL,
    `firstname` VARCHAR(255) NULL,
    `lastname` VARCHAR(255) NULL,
    `firstname_passport` VARCHAR(255) NULL,
    `lastname_passport` VARCHAR(255) NULL,
    `country_passport_id` INTEGER NULL,
    `prefix_id` INTEGER NULL,
    `gender_id` INTEGER NULL,
    `birthday` DATE NULL,
    `passport` VARCHAR(255) NULL,
    `is_booker` INTEGER NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`traveler_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_applications_travelers_authentication` (
    `users_applications_travelers_authentication_id` INTEGER NOT NULL AUTO_INCREMENT,
    `traveler_id` INTEGER NULL,
    `id_card` VARCHAR(255) NULL,
    `expiration_date` DATE NULL,
    `issue_date` DATE NULL,
    `card_issue_location` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`users_applications_travelers_authentication_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_applications_travelers_contact` (
    `users_applications_travelers_contact_id` INTEGER NOT NULL AUTO_INCREMENT,
    `traveler_id` INTEGER NULL,
    `country_code` INTEGER NULL,
    `tel` VARCHAR(255) NULL,
    `email` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`users_applications_travelers_contact_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_applications_travellers_address` (
    `users_applications_travelers_address_id` INTEGER NOT NULL AUTO_INCREMENT,
    `traveler_id` INTEGER NULL,
    `address` VARCHAR(255) NULL,
    `province_id` INTEGER NULL,
    `sub_district_id` INTEGER NULL,
    `district_id` INTEGER NULL,
    `postal_code` VARCHAR(255) NULL,
    `created_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`users_applications_travelers_address_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_company` (
    `users_company_id` INTEGER NOT NULL AUTO_INCREMENT,
    `username` VARCHAR(255) NULL,
    `password` TEXT NULL,
    `company_name` TEXT NULL,
    `firstname` VARCHAR(255) NULL,
    `lastname` VARCHAR(255) NULL,
    `phone` VARCHAR(20) NULL,
    `email` VARCHAR(255) NULL,
    `created_at` TIMESTAMP(0) NULL,
    `updated_at` TIMESTAMP(0) NULL,

    PRIMARY KEY (`users_company_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_credentials` (
    `users_credentials_id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(255) NULL,
    `password` VARCHAR(255) NULL,
    `google_id` VARCHAR(255) NULL,
    `facebook_id` VARCHAR(255) NULL,
    `session_id` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    PRIMARY KEY (`users_credentials_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users_credentials_address` (
    `users_credentials_address_id` INTEGER NOT NULL AUTO_INCREMENT,
    `users_credentials_id` INTEGER NULL,
    `users_applications_id` INTEGER NULL,
    `prefix` VARCHAR(255) NULL,
    `firstname` VARCHAR(255) NULL,
    `lastname` VARCHAR(255) NULL,
    `phone_number` VARCHAR(10) NULL,
    `address` TEXT NULL,
    `district_id` INTEGER NULL,
    `amphur_id` INTEGER NULL,
    `province_id` INTEGER NULL,
    `country_id` INTEGER NULL,
    `postal_code` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`users_credentials_address_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vc_order` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `order_id` INTEGER NULL,
    `order_traveler_id` INTEGER NULL,
    `orderId` VARCHAR(255) NULL,
    `refOrder` VARCHAR(255) NULL,
    `number_order` VARCHAR(255) NULL,
    `url` VARCHAR(255) NULL,
    `isVerified` VARCHAR(255) NULL,
    `status` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vc_orderdetail` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `vc_order_id` INTEGER NULL,
    `orderId` VARCHAR(255) NULL,
    `iccid` VARCHAR(255) NULL,
    `smdpAddress` VARCHAR(255) NULL,
    `activationCode` VARCHAR(255) NULL,
    `lpa` VARCHAR(255) NULL,
    `accessPointName` VARCHAR(255) NULL,
    `phoneNumber` VARCHAR(255) NULL,
    `rechargeable` VARCHAR(255) NULL,
    `valid` INTEGER NULL,
    `resellerCost` DECIMAL(10, 2) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vc_packages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pk_id` VARCHAR(255) NULL,
    `name` VARCHAR(255) NULL,
    `price` DECIMAL(10, 2) NULL,
    `discount` DECIMAL(10, 2) NULL,
    `wholesale_price` DECIMAL(10, 2) NULL,
    `data_details` VARCHAR(255) NULL,
    `resource` VARCHAR(255) NULL,
    `brand` VARCHAR(255) NULL,
    `type` VARCHAR(255) NULL,
    `system` VARCHAR(255) NULL,
    `totalGB` DECIMAL(10, 1) NULL,
    `validity_date` INTEGER NULL,
    `usage_days_count` VARCHAR(255) NULL,
    `cut_off_time` VARCHAR(255) NULL,
    `apn` VARCHAR(255) NULL,
    `activate_within` VARCHAR(255) NULL,
    `check_usage` INTEGER NULL,
    `remark` VARCHAR(255) NULL,
    `4G_5G` VARCHAR(255) NULL,
    `supported_countries` VARCHAR(255) NULL,
    `region` INTEGER NULL,
    `network` VARCHAR(255) NULL,
    `status` INTEGER NULL DEFAULT 0,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vc_region` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(255) NULL,
    `status` INTEGER NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `withdrawals` (
    `withdrawals_id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `users_applications_transfers_id` INTEGER NULL,
    `number_withdrawals` VARCHAR(255) NULL,
    `amount` INTEGER NULL,
    `status` ENUM('pending', 'completed', 'failed') NULL DEFAULT 'pending',
    `withdrawal_date` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `note` TEXT NULL,
    `created_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`withdrawals_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `users_applications_coupons` ADD CONSTRAINT `users_applications_coupons_coupons_id_fkey` FOREIGN KEY (`coupons_id`) REFERENCES `coupons`(`coupons_id`) ON DELETE SET NULL ON UPDATE CASCADE;
