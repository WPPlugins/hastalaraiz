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
            'name'               => 'Individus',
            'singular_name'      => 'Individu',
            'add_new'            => 'Ajouter un individu',
            'add_new_item'       => 'Ajouter un nouvel individu',
            'edit_item'          => 'Modifier l\'individu',
            'new_item'           => 'Nouvel individu',
            'view_item'          => 'Voir l\'individu',
            'search_items'       => 'Rechercher un individu',
            'not_found'          => 'Aucun individu trouvé',
            'not_found_in_trash' => 'Aucun individu dans la corbeille',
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
            'name'               => 'Familles & Unions',
            'singular_name'      => 'Famille / Union',
            'add_new'            => 'Ajouter une union',
            'add_new_item'       => 'Ajouter une nouvelle union',
            'edit_item'          => 'Modifier l\'union',
            'new_item'           => 'Nouvelle union',
            'view_item'          => 'Voir l\'union',
            'search_items'       => 'Rechercher une union',
            'not_found'          => 'Aucune union trouvée',
            'not_found_in_trash' => 'Aucune union dans la corbeille',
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
    echo '<h1>HastaLaRaiz - Tableau de bord généalogique</h1>';
    echo '<p>Bienvenue dans votre espace de gestion généalogique. Utilisez les sous-menus pour gérer vos <strong>Individus</strong> et vos <strong>Familles</strong>.</p>';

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