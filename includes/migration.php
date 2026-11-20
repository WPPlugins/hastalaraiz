<?php
/**
 * Migration des anciens noms internes (préfixe « cdr ») vers le préfixe « hlraiz ».
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

define( 'HLRAIZ_DB_VERSION', '2' );

/**
 * Renomme types de contenu, métadonnées, option et shortcode hérités de l'ancien préfixe.
 */
function hlraiz_maybe_migrate_legacy_prefix() {
    if ( get_option( 'hlraiz_db_version' ) === HLRAIZ_DB_VERSION ) {
        return;
    }

    global $wpdb;

    // phpcs:disable WordPress.DB.DirectDatabaseQuery
    $wpdb->update( $wpdb->posts, array( 'post_type' => 'hlraiz_person' ), array( 'post_type' => 'cdr_person' ) );
    $wpdb->update( $wpdb->posts, array( 'post_type' => 'hlraiz_family' ), array( 'post_type' => 'cdr_family' ) );

    $meta_keys = array( 'birth_date', 'death_date', 'gender', 'photo_id', 'parent_1', 'parent_2', 'children', 'user_id' );
    foreach ( $meta_keys as $key ) {
        $wpdb->update( $wpdb->postmeta, array( 'meta_key' => '_hlraiz_' . $key ), array( 'meta_key' => '_cdr_' . $key ) );
    }

    $wpdb->query(
        $wpdb->prepare(
            "UPDATE {$wpdb->posts} SET post_content = REPLACE(post_content, %s, %s) WHERE post_content LIKE %s",
            '[cdr_genealogy_tree',
            '[hlraiz_genealogy_tree',
            '%' . $wpdb->esc_like( '[cdr_genealogy_tree' ) . '%'
        )
    );
    // phpcs:enable

    $legacy_visibility = get_option( 'cdrgen_visibility', null );
    if ( null !== $legacy_visibility ) {
        update_option( 'hlraiz_visibility', $legacy_visibility );
        delete_option( 'cdrgen_visibility' );
    }

    wp_cache_flush();
    update_option( 'hlraiz_db_version', HLRAIZ_DB_VERSION );
    update_option( 'hlraiz_flush_rewrite', 1 );
}
add_action( 'init', 'hlraiz_maybe_migrate_legacy_prefix', 5 );

/**
 * Régénère les règles de réécriture après la migration (les types de contenu ont changé de nom).
 */
function hlraiz_flush_rewrite_after_migration() {
    if ( get_option( 'hlraiz_flush_rewrite' ) ) {
        delete_option( 'hlraiz_flush_rewrite' );
        flush_rewrite_rules();
    }
}
add_action( 'init', 'hlraiz_flush_rewrite_after_migration', 99 );
