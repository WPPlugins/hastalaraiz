<?php
/**
 * Enregistrement des Custom Post Types (CPT) pour la généalogie.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function hlraiz_register_post_types() {
    // S'assurer que le support des vignettes / images mises en avant est actif
    add_theme_support( 'post-thumbnails' );

    // 1. CPT : Les Individus (hlraiz_person)
    register_post_type( 'hlraiz_person', array(
        'labels' => array(
            'name'               => __( 'People', 'hastalaraiz' ),
            'singular_name'      => __( 'Person', 'hastalaraiz' ),
            'add_new'            => __( 'Add person', 'hastalaraiz' ),
            'add_new_item'       => __( 'Add new person', 'hastalaraiz' ),
            'edit_item'          => __( 'Edit person', 'hastalaraiz' ),
            'new_item'           => __( 'New person', 'hastalaraiz' ),
            'view_item'          => __( 'View person', 'hastalaraiz' ),
            'search_items'       => __( 'Search people', 'hastalaraiz' ),
            'not_found'          => __( 'No people found', 'hastalaraiz' ),
            'not_found_in_trash' => __( 'No people found in Trash', 'hastalaraiz' ),
        ),
        'public'             => true,
        'has_archive'        => true,
        'menu_icon'          => 'dashicons-id',
        'supports'           => array( 'title', 'editor', 'thumbnail' ),
        'show_in_rest'       => true,
        'show_in_menu'       => 'hastalaraiz',
    ) );

    // 2. CPT : Les Familles / Unions (hlraiz_family)
    register_post_type( 'hlraiz_family', array(
        'labels' => array(
            'name'               => __( 'Families & Unions', 'hastalaraiz' ),
            'singular_name'      => __( 'Family / Union', 'hastalaraiz' ),
            'add_new'            => __( 'Add union', 'hastalaraiz' ),
            'add_new_item'       => __( 'Add new union', 'hastalaraiz' ),
            'edit_item'          => __( 'Edit union', 'hastalaraiz' ),
            'new_item'           => __( 'New union', 'hastalaraiz' ),
            'view_item'          => __( 'View union', 'hastalaraiz' ),
            'search_items'       => __( 'Search unions', 'hastalaraiz' ),
            'not_found'          => __( 'No unions found', 'hastalaraiz' ),
            'not_found_in_trash' => __( 'No unions found in Trash', 'hastalaraiz' ),
        ),
        'public'             => true,
        'has_archive'        => true,
        'menu_icon'          => 'dashicons-groups',
        'supports'           => array( 'title' ),
        'show_in_rest'       => true,
        'show_in_menu'       => 'hastalaraiz',
    ) );
}
add_action( 'init', 'hlraiz_register_post_types' );

/**
 * Désactiver l'éditeur Gutenberg pour nos CPT pour forcer l'affichage classique des Meta Boxes
 */
function hlraiz_disable_gutenberg( $use_block_editor, $post_type ) {
    if ( 'hlraiz_person' === $post_type || 'hlraiz_family' === $post_type ) {
        return false;
    }
    return $use_block_editor;
}
add_filter( 'use_block_editor_for_post_type', 'hlraiz_disable_gutenberg', 10, 2 );

/**
 * Créer le menu parent dans l'administration WordPress
 */
function hlraiz_register_admin_menu() {
    add_menu_page(
        'HastaLaRaiz',
        'HastaLaRaiz',
        'manage_options',              
        'hastalaraiz',           
        'hlraiz_genealogie_dashboard_page', 
        'dashicons-networking',
        30
    );
}
add_action( 'admin_menu', 'hlraiz_register_admin_menu' );

/**
 * Vue de la page principale du menu "HastaLaRaiz"
 */
function hlraiz_genealogie_dashboard_page() {
    echo '<div class="wrap">';
    echo '<h1>' . esc_html__( 'HastaLaRaiz – Family tree dashboard', 'hastalaraiz' ) . '</h1>';
    echo '<p>' . esc_html__( 'Welcome to your family tree workspace. Use the submenus to manage your people and your families.', 'hastalaraiz' ) . '</p>';

    $visibility = get_option( 'hlraiz_visibility', 'public' );
    echo '<h2>' . esc_html__( 'Visibility', 'hastalaraiz' ) . '</h2>';
    echo '<form method="post" action="' . esc_url( admin_url( 'options.php' ) ) . '">';
    settings_fields( 'hlraiz_settings' );
    echo '<p><label><input type="radio" name="hlraiz_visibility" value="public" ' . checked( $visibility, 'public', false ) . '> '
        . esc_html__( 'Public: everyone can see the tree', 'hastalaraiz' ) . '</label></p>';
    echo '<p><label><input type="radio" name="hlraiz_visibility" value="members" ' . checked( $visibility, 'members', false ) . '> '
        . esc_html__( 'Members only: the tree, its data and the person pages require a logged-in account', 'hastalaraiz' ) . '</label></p>';
    submit_button();
    echo '</form>';
    echo '</div>';
}