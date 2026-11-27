<?php
/**
 * Visibilité de l'arbre : public (par défaut) ou réservé aux membres connectés.
 *
 * En mode « membres », l'arbre (shortcode), l'API REST du plugin, les routes
 * REST wp/v2 des individus et des familles, ainsi que leurs pages publiques,
 * ne sont accessibles qu'aux utilisateurs connectés.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * L'arbre est-il réservé aux membres connectés ?
 */
function hlraiz_is_members_only() {
    return 'members' === get_option( 'hlraiz_visibility', 'public' );
}

/**
 * Le visiteur courant peut-il voir l'arbre et les données généalogiques ?
 *
 * Filtrable via « hlraiz_can_view_tree » pour des règles plus fines.
 */
function hlraiz_can_view_tree() {
    $can = ! hlraiz_is_members_only() || is_user_logged_in();
    return (bool) apply_filters( 'hlraiz_can_view_tree', $can );
}

/**
 * Réglage enregistré dans les options WordPress.
 */
function hlraiz_register_settings() {
    register_setting( 'hlraiz_settings', 'hlraiz_visibility', array(
        'type'              => 'string',
        'default'           => 'public',
        'sanitize_callback' => 'hlraiz_sanitize_visibility',
    ) );
}
add_action( 'admin_init', 'hlraiz_register_settings' );

function hlraiz_sanitize_visibility( $value ) {
    return in_array( $value, array( 'public', 'members' ), true ) ? $value : 'public';
}

/**
 * Bloque les routes REST wp/v2 des individus et familles pour les visiteurs non autorisés.
 */
function hlraiz_protect_core_rest_routes( $result, $server, $request ) {
    if ( null !== $result || hlraiz_can_view_tree() ) {
        return $result;
    }
    $route = $request->get_route();
    if ( 0 === strpos( $route, '/wp/v2/hlraiz_person' ) || 0 === strpos( $route, '/wp/v2/hlraiz_family' ) ) {
        return new WP_Error(
            'rest_forbidden',
            __( 'This data is reserved for logged-in members.', 'hastalaraiz' ),
            array( 'status' => rest_authorization_required_code() )
        );
    }
    return $result;
}
add_filter( 'rest_pre_dispatch', 'hlraiz_protect_core_rest_routes', 10, 3 );

/**
 * Redirige vers la connexion les visiteurs non autorisés qui ouvrent une fiche ou une archive.
 */
function hlraiz_protect_public_pages() {
    if ( hlraiz_can_view_tree() ) {
        return;
    }
    if ( is_singular( array( 'hlraiz_person', 'hlraiz_family' ) ) || is_post_type_archive( array( 'hlraiz_person', 'hlraiz_family' ) ) ) {
        auth_redirect();
    }
}
add_action( 'template_redirect', 'hlraiz_protect_public_pages' );

/**
 * Exclut individus et familles du sitemap quand l'arbre est réservé aux membres.
 */
function hlraiz_sitemap_post_types( $post_types ) {
    if ( hlraiz_is_members_only() ) {
        unset( $post_types['hlraiz_person'], $post_types['hlraiz_family'] );
    }
    return $post_types;
}
add_filter( 'wp_sitemaps_post_types', 'hlraiz_sitemap_post_types' );
