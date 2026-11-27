<?php
/**
 * Affichage généalogique dynamique avec D3.js.
 * - Tri chronologique de gauche à droite par date de naissance.
 * - Courbes de Bézier fluides (liens organiques entre générations).
 * - Palette de couleurs harmonieuse et identifiable par génération.
 * - Ombres portées douces (drop-shadow alpha) et cartes modernes.
 * - Support complet des familles recomposées / multi-unions.
 * - Barre de commandes (zoom +, -, centrer) et légende des générations.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}


/**
 * Enregistre les scripts et styles de l'arbre (chargés uniquement par le shortcode).
 */
function hlraiz_register_frontend_assets() {
    $base_url = plugin_dir_url( dirname( __FILE__ ) );
    $base_dir = plugin_dir_path( dirname( __FILE__ ) );

    wp_register_script( 'hlraiz-d3', $base_url . 'assets/vendor/d3.min.js', array(), '7.8.5', true );
    wp_register_script(
        'hlraiz-genealogy-tree',
        $base_url . 'assets/js/genealogy-tree.js',
        array( 'hlraiz-d3', 'wp-i18n' ),
        filemtime( $base_dir . 'assets/js/genealogy-tree.js' ),
        true
    );
    wp_set_script_translations( 'hlraiz-genealogy-tree', 'hastalaraiz', plugin_dir_path( dirname( __FILE__ ) ) . 'languages' );
    wp_localize_script( 'hlraiz-genealogy-tree', 'hlraizSettings', array(
        'apiUrl'     => esc_url_raw( rest_url( 'hlraiz/v1/genealogy' ) ),
        'nonce'      => wp_create_nonce( 'wp_rest' ),
        'jspdfUrl'   => $base_url . 'assets/vendor/jspdf.umd.min.js',
        'svg2pdfUrl' => $base_url . 'assets/vendor/svg2pdf.umd.min.js',
    ) );

    wp_register_style(
        'hlraiz-genealogy-tree',
        $base_url . 'assets/css/genealogy-tree.css',
        array(),
        filemtime( $base_dir . 'assets/css/genealogy-tree.css' )
    );
}
add_action( 'wp_enqueue_scripts', 'hlraiz_register_frontend_assets' );

function hlraiz_genealogy_shortcode() {
    if ( ! hlraiz_can_view_tree() ) {
        return '<p class="hlraiz-genealogy-restricted">'
            . esc_html__( 'The family tree is reserved for logged-in members.', 'hastalaraiz' )
            . ' <a href="' . esc_url( wp_login_url( get_permalink() ) ) . '">' . esc_html__( 'Log in', 'hastalaraiz' ) . '</a></p>';
    }

    wp_enqueue_script( 'hlraiz-genealogy-tree' );
    wp_enqueue_style( 'hlraiz-genealogy-tree' );

    ob_start();
    ?>
    <div class="hlraiz-genealogy-wrapper" id="hlraiz-genealogy-container">
        <svg id="hlraiz-genealogy-svg"></svg>
        
        <div class="hlraiz-toolbar">
            <button id="hlraiz-btn-zoom-in" title="<?php esc_attr_e( 'Zoom in', 'hastalaraiz' ); ?>">+</button>
            <button id="hlraiz-btn-zoom-out" title="<?php esc_attr_e( 'Zoom out', 'hastalaraiz' ); ?>">−</button>
            <button id="hlraiz-btn-zoom-reset" title="<?php esc_attr_e( 'Reset view', 'hastalaraiz' ); ?>" style="font-size: 13px;">⤢</button>
            <button id="hlraiz-btn-fullscreen" title="<?php esc_attr_e( 'Full screen', 'hastalaraiz' ); ?>" aria-pressed="false" style="font-size: 15px;">⛶</button>
            <button id="hlraiz-btn-export-pdf" title="<?php esc_attr_e( 'Export the tree as PDF', 'hastalaraiz' ); ?>" style="font-size: 10px; font-weight: 700;">PDF</button>
            <button id="hlraiz-btn-find-me" title="<?php esc_attr_e( 'Find me in the tree', 'hastalaraiz' ); ?>" style="font-size: 9px; font-weight: 800; display: none;"><?php echo esc_html_x( 'ME', 'toolbar button: find me in the tree', 'hastalaraiz' ); ?></button>
        </div>

        <div class="hlraiz-legend" id="hlraiz-generation-legend"></div>

        <div class="hlraiz-detail-overlay" id="hlraiz-detail-overlay" aria-hidden="true">
            <div class="hlraiz-detail-panel" role="dialog" aria-modal="true" aria-labelledby="hlraiz-detail-name">
                <button class="hlraiz-detail-close" id="hlraiz-detail-close" title="<?php esc_attr_e( 'Close', 'hastalaraiz' ); ?>">×</button>
                <div id="hlraiz-detail-content"></div>
            </div>
        </div>

        <div id="hlraiz-tree-loading" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); font-size: 14px; color: #64748b; font-weight: 500;">
            <?php esc_html_e( 'Loading the tree…', 'hastalaraiz' ); ?>
        </div>
    </div>
    <?php
    return ob_get_clean();
}
add_shortcode( 'hlraiz_genealogy_tree', 'hlraiz_genealogy_shortcode' );
