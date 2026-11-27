<?php
/**
 * Plugin Name: HastaLaRaiz – Family Tree & Genealogy
 * Description: Interactive, compact family trees for WordPress, blended families included.
 * Version: 0.6.0
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * Author: bublboblz
 * License: GPLv2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain: hastalaraiz
 * Domain Path: /languages
 *
 * À propos du nom : ce plugin s'appelait auparavant « Généalogie ». Ce nom a été
 * jugé trop générique lors de la revue du répertoire WordPress.org (octobre 2026),
 * il a donc été renommé « HastaLaRaiz ». Le nom rend hommage à la chanson
 * « Hasta la Raíz » de Natalia Lafourcade, qui parle de porter ses racines avec
 * soi où que l'on aille : exactement ce que veut faire un arbre généalogique.
 * Le plugin n'est pas affilié à l'artiste ni à son œuvre.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

// Traductions embarquées (repli tant que les paquets de langue WordPress.org ne sont pas disponibles)
function hlraiz_load_textdomain() {
    load_plugin_textdomain( 'hastalaraiz', false, dirname( plugin_basename( __FILE__ ) ) . '/languages' );
}
add_action( 'init', 'hlraiz_load_textdomain', 1 );

// 0. Migration des anciens noms internes
require_once plugin_dir_path( __FILE__ ) . 'includes/migration.php';

// 1. D'abord, on enregistre les Custom Post Types (CPT) et le menu parent
require_once plugin_dir_path( __FILE__ ) . 'includes/post-types.php';
require_once plugin_dir_path( __FILE__ ) . 'includes/dashboard.php';

// 2. Ensuite, on charge les Meta Boxes qui se rattachent à ces CPT
require_once plugin_dir_path( __FILE__ ) . 'includes/meta-boxes.php';

// 2b. Visibilité (public / membres connectés)
require_once plugin_dir_path( __FILE__ ) . 'includes/visibility.php';

// 2c. Lien entre un compte du site et une fiche individu
require_once plugin_dir_path( __FILE__ ) . 'includes/user-link.php';

// 3. Charger l'API REST
require_once plugin_dir_path( __FILE__ ) . 'includes/rest-api.php';

// 4. Charger l'affichage front-end (Shortcode & JS)
require_once plugin_dir_path( __FILE__ ) . 'includes/frontend.php';

//9