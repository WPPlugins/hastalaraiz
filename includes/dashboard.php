<?php
/**
 * Page d'accueil du menu « HastaLaRaiz » : prise en main, état de l'arbre, réglages et aide.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/**
 * Rassemble les chiffres affichés sur le tableau de bord.
 *
 * @return array
 */
function hlraiz_dashboard_stats() {
    $persons = get_posts( array(
        'post_type'      => 'hlraiz_person',
        'post_status'    => 'publish',
        'posts_per_page' => -1,
        'orderby'        => 'title',
        'order'          => 'ASC',
    ) );
    $families = get_posts( array(
        'post_type'      => 'hlraiz_family',
        'post_status'    => 'publish',
        'posts_per_page' => -1,
        'fields'         => 'ids',
    ) );

    // Les familles peuvent référencer les individus par ID ou (anciennes données) par slug.
    $by_slug = array();
    foreach ( $persons as $p ) {
        $by_slug[ $p->post_name ] = (int) $p->ID;
    }
    $resolve = function ( $value ) use ( $by_slug ) {
        $value = trim( (string) $value );
        if ( '' === $value || '0' === $value ) {
            return 0;
        }
        if ( ctype_digit( $value ) ) {
            return (int) $value;
        }
        return isset( $by_slug[ $value ] ) ? $by_slug[ $value ] : 0;
    };

    $in_union = array();
    foreach ( $families as $fid ) {
        $members  = array( get_post_meta( $fid, '_hlraiz_parent_1', true ), get_post_meta( $fid, '_hlraiz_parent_2', true ) );
        $children = get_post_meta( $fid, '_hlraiz_children', true );
        if ( ! is_array( $children ) ) {
            $children = preg_split( '/[,|\s]+/', (string) $children );
        }
        foreach ( array_merge( $members, (array) $children ) as $m ) {
            $id = $resolve( is_array( $m ) ? reset( $m ) : $m );
            if ( $id ) {
                $in_union[ $id ] = true;
            }
        }
    }

    $stats = array(
        'people'     => count( $persons ),
        'unions'     => count( $families ),
        'photo'      => 0,
        'birth'      => 0,
        'linked'     => 0,
        'isolated'   => array(),
        'incomplete' => array(),
    );
    foreach ( $persons as $p ) {
        $has_photo = has_post_thumbnail( $p->ID );
        $has_birth = '' !== (string) get_post_meta( $p->ID, '_hlraiz_birth_date', true );
        $stats['photo']  += $has_photo ? 1 : 0;
        $stats['birth']  += $has_birth ? 1 : 0;
        $stats['linked'] += get_post_meta( $p->ID, HLRAIZ_USER_META, true ) ? 1 : 0;
        if ( $stats['people'] > 1 && ! isset( $in_union[ $p->ID ] ) && ! get_post_meta( $p->ID, '_hlraiz_friend_of', true ) ) {
            $stats['isolated'][] = $p;
        }
        if ( ! $has_birth ) {
            $stats['incomplete'][] = $p;
        }
    }

    $stats['tree_pages'] = get_posts( array(
        'post_type'      => array( 'page', 'post' ),
        'post_status'    => 'publish',
        'posts_per_page' => 3,
        's'              => '[hlraiz_genealogy_tree',
        'no_found_rows'  => true,
    ) );

    return $stats;
}

/**
 * Liste courte de fiches, chacune avec un lien de modification.
 */
function hlraiz_dashboard_person_links( $persons, $max = 8 ) {
    $out = array();
    foreach ( array_slice( $persons, 0, $max ) as $p ) {
        $out[] = '<a href="' . esc_url( get_edit_post_link( $p->ID ) ) . '">' . esc_html( get_the_title( $p ) ) . '</a>';
    }
    $more = count( $persons ) - $max;
    if ( $more > 0 ) {
        /* translators: %d: number of other people not listed. */
        $out[] = esc_html( sprintf( _n( 'and %d other', 'and %d others', $more, 'hastalaraiz' ), $more ) );
    }
    return implode( ', ', $out );
}

/**
 * Vue de la page principale du menu « HastaLaRaiz ».
 */
function hlraiz_genealogie_dashboard_page() {
    $s          = hlraiz_dashboard_stats();
    $visibility = get_option( 'hlraiz_visibility', 'public' );
    $shortcode  = '[hlraiz_genealogy_tree]';
    $plugin     = get_file_data( dirname( __DIR__ ) . '/hastalaraiz.php', array( 'Version' => 'Version' ) );
    $pct        = function ( $n ) use ( $s ) {
        return $s['people'] ? (int) round( 100 * $n / $s['people'] ) : 0;
    };
    ?>
    <div class="wrap hlraiz-dash">
        <style>
            .hlraiz-dash .hlraiz-head{display:flex;align-items:center;gap:12px;margin:8px 0 4px}
            .hlraiz-dash .hlraiz-head .dashicons{font-size:36px;width:36px;height:36px;color:#2271b1}
            .hlraiz-dash .hlraiz-head h1{padding:0;margin:0}
            .hlraiz-dash .hlraiz-version{color:#646970;font-size:13px}
            .hlraiz-dash .hlraiz-grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(260px,1fr);gap:20px;margin-top:16px}
            @media (max-width:960px){.hlraiz-dash .hlraiz-grid{grid-template-columns:1fr}}
            .hlraiz-dash .hlraiz-card{background:#fff;border:1px solid #dcdcde;border-radius:4px;padding:16px 20px;margin-bottom:20px}
            .hlraiz-dash .hlraiz-card h2{margin:0 0 12px;font-size:16px}
            .hlraiz-dash .hlraiz-steps{list-style:none;margin:0;padding:0}
            .hlraiz-dash .hlraiz-step{display:flex;gap:14px;padding:12px 0;border-top:1px solid #f0f0f1}
            .hlraiz-dash .hlraiz-step:first-child{border-top:0;padding-top:0}
            .hlraiz-dash .hlraiz-num{flex:0 0 30px;height:30px;border-radius:50%;background:#2271b1;color:#fff;font-weight:600;display:flex;align-items:center;justify-content:center}
            .hlraiz-dash .hlraiz-step.is-done .hlraiz-num{background:#00a32a}
            .hlraiz-dash .hlraiz-step p{margin:4px 0}
            .hlraiz-dash .hlraiz-state{color:#50575e}
            .hlraiz-dash .hlraiz-actions{margin-top:8px!important}
            .hlraiz-dash .hlraiz-code{font-family:monospace;width:17em}
            .hlraiz-dash .hlraiz-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px;margin-bottom:12px}
            .hlraiz-dash .hlraiz-stat{background:#f6f7f7;border-radius:4px;padding:10px 12px}
            .hlraiz-dash .hlraiz-stat b{display:block;font-size:24px;line-height:1.2}
            .hlraiz-dash .hlraiz-stat span{color:#50575e}
            .hlraiz-dash .hlraiz-bar{height:6px;background:#dcdcde;border-radius:3px;margin-top:6px;overflow:hidden}
            .hlraiz-dash .hlraiz-bar i{display:block;height:100%;background:#2271b1}
            .hlraiz-dash .hlraiz-todo{margin:10px 0 0;padding:10px 12px;background:#fcf9e8;border-left:4px solid #dba617}
            .hlraiz-dash .hlraiz-ok{margin:10px 0 0;padding:10px 12px;background:#edfaef;border-left:4px solid #00a32a}
            .hlraiz-dash .hlraiz-side ul{margin:0;padding-left:18px;list-style:disc}
            .hlraiz-dash .hlraiz-side li{margin-bottom:8px}
        </style>

        <div class="hlraiz-head">
            <span class="dashicons dashicons-networking" aria-hidden="true"></span>
            <h1><?php esc_html_e( 'HastaLaRaiz – Family tree dashboard', 'hastalaraiz' ); ?></h1>
            <?php if ( ! empty( $plugin['Version'] ) ) : ?>
                <span class="hlraiz-version"><?php echo esc_html( 'v' . $plugin['Version'] ); ?></span>
            <?php endif; ?>
        </div>
        <hr class="wp-header-end">
        <p><?php esc_html_e( 'Welcome to your family tree workspace. Use the submenus to manage your people and your families.', 'hastalaraiz' ); ?></p>

        <div class="hlraiz-grid">
            <div class="hlraiz-main">

                <div class="hlraiz-card">
                    <h2><?php esc_html_e( 'Getting started in 3 steps', 'hastalaraiz' ); ?></h2>
                    <ol class="hlraiz-steps">
                        <?php
                        $steps = array(
                            array(
                                'done'  => $s['people'] > 0,
                                'title' => __( 'Add the people', 'hastalaraiz' ),
                                'text'  => __( 'One entry per family member: a name, and optionally a photo, dates and a short biography.', 'hastalaraiz' ),
                                /* translators: %d: number of people already created. */
                                'state' => sprintf( _n( '%d person so far.', '%d people so far.', $s['people'], 'hastalaraiz' ), $s['people'] ),
                                'links' => array(
                                    admin_url( 'post-new.php?post_type=hlraiz_person' ) => __( 'Add person', 'hastalaraiz' ),
                                    admin_url( 'edit.php?post_type=hlraiz_person' )     => __( 'See all people', 'hastalaraiz' ),
                                ),
                            ),
                            array(
                                'done'  => $s['unions'] > 0,
                                'title' => __( 'Link them with unions', 'hastalaraiz' ),
                                'text'  => __( 'One union per couple (or single parent): pick the parents and tick their children. The tree is built from the unions alone.', 'hastalaraiz' ),
                                /* translators: %d: number of unions already created. */
                                'state' => sprintf( _n( '%d union so far.', '%d unions so far.', $s['unions'], 'hastalaraiz' ), $s['unions'] ),
                                'links' => array(
                                    admin_url( 'post-new.php?post_type=hlraiz_family' ) => __( 'Add union', 'hastalaraiz' ),
                                    admin_url( 'edit.php?post_type=hlraiz_family' )     => __( 'See all unions', 'hastalaraiz' ),
                                ),
                            ),
                            array(
                                'done'  => ! empty( $s['tree_pages'] ),
                                'title' => __( 'Show the tree', 'hastalaraiz' ),
                                'text'  => __( 'Add this shortcode to a page, for example in a Shortcode block, then publish it:', 'hastalaraiz' ),
                                'state' => $s['tree_pages'] ? __( 'The tree is already displayed on:', 'hastalaraiz' ) : __( 'No page displays the tree yet.', 'hastalaraiz' ),
                                'links' => array( admin_url( 'post-new.php?post_type=page' ) => __( 'Create a page', 'hastalaraiz' ) ),
                            ),
                        );
                        foreach ( $steps as $i => $step ) :
                            ?>
                            <li class="hlraiz-step<?php echo $step['done'] ? ' is-done' : ''; ?>">
                                <span class="hlraiz-num" aria-hidden="true"><?php echo $step['done'] ? '&#10003;' : (int) ( $i + 1 ); ?></span>
                                <div>
                                    <strong><?php echo esc_html( $step['title'] ); ?></strong>
                                    <p><?php echo esc_html( $step['text'] ); ?></p>
                                    <?php if ( 2 === $i ) : ?>
                                        <p><input type="text" class="hlraiz-code" readonly value="<?php echo esc_attr( $shortcode ); ?>" onfocus="this.select();" aria-label="<?php esc_attr_e( 'Shortcode', 'hastalaraiz' ); ?>"></p>
                                    <?php endif; ?>
                                    <p class="hlraiz-state">
                                        <?php echo esc_html( $step['state'] ); ?>
                                        <?php if ( 2 === $i ) : ?>
                                            <?php foreach ( $s['tree_pages'] as $page ) : ?>
                                                <a href="<?php echo esc_url( get_permalink( $page ) ); ?>"><?php echo esc_html( get_the_title( $page ) ); ?></a>
                                            <?php endforeach; ?>
                                        <?php endif; ?>
                                    </p>
                                    <p class="hlraiz-actions">
                                        <?php
                                        $first = true;
                                        foreach ( $step['links'] as $url => $label ) :
                                            ?>
                                            <a class="button<?php echo ( $first && ! $step['done'] ) ? ' button-primary' : ''; ?>" href="<?php echo esc_url( $url ); ?>"><?php echo esc_html( $label ); ?></a>
                                            <?php
                                            $first = false;
                                        endforeach;
                                        ?>
                                    </p>
                                </div>
                            </li>
                        <?php endforeach; ?>
                    </ol>
                </div>

                <?php if ( $s['people'] ) : ?>
                <div class="hlraiz-card">
                    <h2><?php esc_html_e( 'Your tree at a glance', 'hastalaraiz' ); ?></h2>
                    <div class="hlraiz-stats">
                        <div class="hlraiz-stat"><b><?php echo (int) $s['people']; ?></b><span><?php esc_html_e( 'People', 'hastalaraiz' ); ?></span></div>
                        <div class="hlraiz-stat"><b><?php echo (int) $s['unions']; ?></b><span><?php esc_html_e( 'Unions', 'hastalaraiz' ); ?></span></div>
                        <div class="hlraiz-stat">
                            <b><?php echo (int) $pct( $s['photo'] ); ?>&nbsp;%</b><span><?php esc_html_e( 'with a photo', 'hastalaraiz' ); ?></span>
                            <div class="hlraiz-bar"><i style="width:<?php echo (int) $pct( $s['photo'] ); ?>%"></i></div>
                        </div>
                        <div class="hlraiz-stat">
                            <b><?php echo (int) $pct( $s['birth'] ); ?>&nbsp;%</b><span><?php esc_html_e( 'with a birth date', 'hastalaraiz' ); ?></span>
                            <div class="hlraiz-bar"><i style="width:<?php echo (int) $pct( $s['birth'] ); ?>%"></i></div>
                        </div>
                        <?php if ( hlraiz_can_link_users() ) : ?>
                        <div class="hlraiz-stat"><b><?php echo (int) $s['linked']; ?></b><span><?php esc_html_e( 'linked accounts', 'hastalaraiz' ); ?></span></div>
                        <?php endif; ?>
                    </div>

                    <?php if ( $s['isolated'] ) : ?>
                        <p class="hlraiz-todo">
                            <strong><?php esc_html_e( 'Not in the tree yet:', 'hastalaraiz' ); ?></strong>
                            <?php echo wp_kses_post( hlraiz_dashboard_person_links( $s['isolated'] ) ); ?><br>
                            <?php esc_html_e( 'These people belong to no union, so the tree cannot place them. Add them to a union as a parent or a child.', 'hastalaraiz' ); ?>
                        </p>
                    <?php endif; ?>
                    <?php if ( $s['incomplete'] ) : ?>
                        <p class="hlraiz-todo">
                            <strong><?php esc_html_e( 'No birth date:', 'hastalaraiz' ); ?></strong>
                            <?php echo wp_kses_post( hlraiz_dashboard_person_links( $s['incomplete'] ) ); ?><br>
                            <?php esc_html_e( 'Siblings are ordered by birth date; without one, they are sorted alphabetically.', 'hastalaraiz' ); ?>
                        </p>
                    <?php endif; ?>
                    <?php if ( ! $s['isolated'] && ! $s['incomplete'] ) : ?>
                        <p class="hlraiz-ok"><?php esc_html_e( 'Everything looks good: every person is in the tree and has a birth date.', 'hastalaraiz' ); ?></p>
                    <?php endif; ?>
                </div>
                <?php endif; ?>

                <div class="hlraiz-card">
                    <h2><?php esc_html_e( 'Visibility', 'hastalaraiz' ); ?></h2>
                    <form method="post" action="<?php echo esc_url( admin_url( 'options.php' ) ); ?>">
                        <?php settings_fields( 'hlraiz_settings' ); ?>
                        <p><label><input type="radio" name="hlraiz_visibility" value="public" <?php checked( $visibility, 'public' ); ?>> <?php esc_html_e( 'Public: everyone can see the tree', 'hastalaraiz' ); ?></label></p>
                        <p><label><input type="radio" name="hlraiz_visibility" value="members" <?php checked( $visibility, 'members' ); ?>> <?php esc_html_e( 'Members only: the tree, its data and the person pages require a logged-in account', 'hastalaraiz' ); ?></label></p>
                        <?php submit_button( null, 'primary', 'submit', false ); ?>
                    </form>
                </div>
            </div>

            <div class="hlraiz-side">
                <div class="hlraiz-card">
                    <h2><?php esc_html_e( 'Good to know', 'hastalaraiz' ); ?></h2>
                    <ul>
                        <li><?php esc_html_e( 'Blended families: a person with several partners simply appears in several unions. Each union keeps its own children.', 'hastalaraiz' ); ?></li>
                        <li><?php esc_html_e( 'Siblings are shown from the eldest (top left) to the youngest.', 'hastalaraiz' ); ?></li>
                        <li><?php esc_html_e( 'Visitors can click a card to open its details, zoom, and export the whole tree as a PDF.', 'hastalaraiz' ); ?></li>
                        <?php if ( hlraiz_can_link_users() ) : ?>
                            <li>
                                <?php esc_html_e( 'Link a site account to a person (on the person, or on the user profile): that member will find their own card highlighted.', 'hastalaraiz' ); ?>
                                <a href="<?php echo esc_url( admin_url( 'users.php' ) ); ?>"><?php esc_html_e( 'Users', 'hastalaraiz' ); ?></a>
                            </li>
                        <?php endif; ?>
                        <li><?php esc_html_e( 'Only publish information about living people with their consent.', 'hastalaraiz' ); ?></li>
                    </ul>
                </div>

                <div class="hlraiz-card">
                    <h2><?php esc_html_e( 'Help & feedback', 'hastalaraiz' ); ?></h2>
                    <ul>
                        <li><a href="https://wordpress.org/plugins/hastalaraiz/" target="_blank" rel="noopener"><?php esc_html_e( 'Plugin page and FAQ', 'hastalaraiz' ); ?></a></li>
                        <li><a href="https://wordpress.org/support/plugin/hastalaraiz/" target="_blank" rel="noopener"><?php esc_html_e( 'Ask a question on the support forum', 'hastalaraiz' ); ?></a></li>
                        <li><a href="https://translate.wordpress.org/projects/wp-plugins/hastalaraiz/" target="_blank" rel="noopener"><?php esc_html_e( 'Help translate the plugin', 'hastalaraiz' ); ?></a></li>
                        <li><a href="https://wordpress.org/support/plugin/hastalaraiz/reviews/#new-post" target="_blank" rel="noopener"><?php esc_html_e( 'Like it? Leave a review', 'hastalaraiz' ); ?></a></li>
                    </ul>
                </div>
            </div>
        </div>
    </div>
    <?php
}
