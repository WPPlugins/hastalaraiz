<?php
/**
 * Lien entre un compte WordPress et une fiche individu de l'arbre.
 *
 * - Le lien est stocké sur la fiche individu (méta « _hlraiz_user_id »).
 * - Un compte est lié à une seule fiche, une fiche à un seul compte.
 * - Seuls les utilisateurs pouvant modifier les comptes (« edit_users », donc les
 *   administrateurs) peuvent créer ou retirer un lien.
 * - Des suggestions sont proposées quand le nom du compte correspond à une fiche.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

define( 'HLRAIZ_USER_META', '_hlraiz_user_id' );

/**
 * L'utilisateur courant peut-il gérer les liens compte ↔ individu ?
 */
function hlraiz_can_link_users() {
    return current_user_can( 'edit_users' );
}

/**
 * Fiche individu liée à un compte (0 si aucune).
 */
function hlraiz_get_person_id_for_user( $user_id ) {
    $user_id = (int) $user_id;
    if ( ! $user_id ) {
        return 0;
    }
    $ids = get_posts( array(
        'post_type'      => 'hlraiz_person',
        'post_status'    => 'any',
        'posts_per_page' => 1,
        'fields'         => 'ids',
        'no_found_rows'  => true,
        'meta_key'       => HLRAIZ_USER_META, // phpcs:ignore WordPress.DB.SlowDBQuery
        'meta_value'     => $user_id, // phpcs:ignore WordPress.DB.SlowDBQuery
    ) );
    return $ids ? (int) $ids[0] : 0;
}

/**
 * Compte lié à une fiche individu (0 si aucun).
 */
function hlraiz_get_user_id_for_person( $person_id ) {
    return (int) get_post_meta( (int) $person_id, HLRAIZ_USER_META, true );
}

/**
 * Table de correspondance compte → fiche, pour les listes (une seule requête).
 */
function hlraiz_get_user_person_map() {
    static $map = null;
    if ( null !== $map ) {
        return $map;
    }
    $map   = array();
    $posts = get_posts( array(
        'post_type'      => 'hlraiz_person',
        'post_status'    => 'any',
        'posts_per_page' => -1,
        'no_found_rows'  => true,
        'meta_key'       => HLRAIZ_USER_META, // phpcs:ignore WordPress.DB.SlowDBQuery
        'meta_compare'   => 'EXISTS',
    ) );
    foreach ( $posts as $p ) {
        $uid = hlraiz_get_user_id_for_person( $p->ID );
        if ( $uid ) {
            $map[ $uid ] = $p;
        }
    }
    return $map;
}

/**
 * Lie un compte à une fiche (en retirant les anciens liens du compte et de la fiche).
 * Avec $person_id = 0, retire simplement le lien du compte.
 */
function hlraiz_link_user_to_person( $user_id, $person_id ) {
    $user_id   = (int) $user_id;
    $person_id = (int) $person_id;

    if ( $user_id ) {
        $old = get_posts( array(
            'post_type'      => 'hlraiz_person',
            'post_status'    => 'any',
            'posts_per_page' => -1,
            'fields'         => 'ids',
            'no_found_rows'  => true,
            'meta_key'       => HLRAIZ_USER_META, // phpcs:ignore WordPress.DB.SlowDBQuery
            'meta_value'     => $user_id, // phpcs:ignore WordPress.DB.SlowDBQuery
        ) );
        foreach ( $old as $pid ) {
            delete_post_meta( $pid, HLRAIZ_USER_META );
        }
    }

    if ( $person_id && 'hlraiz_person' === get_post_type( $person_id ) ) {
        delete_post_meta( $person_id, HLRAIZ_USER_META );
        if ( $user_id ) {
            update_post_meta( $person_id, HLRAIZ_USER_META, $user_id );
        }
    }
}

// -----------------------------------------------------------------------------
// Suggestions par le nom
// -----------------------------------------------------------------------------

/**
 * Normalise un nom pour la comparaison : sans accents, minuscules, espaces simples.
 */
function hlraiz_normalize_name( $name ) {
    $name = strtolower( remove_accents( wp_strip_all_tags( (string) $name ) ) );
    $name = preg_replace( '/[^a-z0-9]+/', ' ', $name );
    return trim( $name );
}

/**
 * Formes de nom d'un compte : « prénom nom », « nom prénom », nom affiché, prénom seul.
 *
 * @return array forme normalisée => score (3 = nom complet, 1 = prénom seul).
 */
function hlraiz_user_name_forms( $user ) {
    $first = hlraiz_normalize_name( get_user_meta( $user->ID, 'first_name', true ) );
    $last  = hlraiz_normalize_name( get_user_meta( $user->ID, 'last_name', true ) );
    $forms = array();
    if ( $first && $last ) {
        $forms[ "$first $last" ] = 3;
        $forms[ "$last $first" ] = 3;
    }
    $display = hlraiz_normalize_name( $user->display_name );
    if ( $display && ! isset( $forms[ $display ] ) ) {
        $forms[ $display ] = 2;
    }
    if ( $first && ! isset( $forms[ $first ] ) ) {
        $forms[ $first ] = 1;
    }
    return $forms;
}

/**
 * Fiches non liées dont le nom correspond au compte, meilleures d'abord.
 *
 * @return WP_Post[]
 */
function hlraiz_suggest_persons_for_user( $user ) {
    $forms = hlraiz_user_name_forms( $user );
    if ( ! $forms ) {
        return array();
    }
    $scored = array();
    $linked = hlraiz_get_user_person_map();
    $taken  = array();
    foreach ( $linked as $p ) {
        $taken[ $p->ID ] = true;
    }
    $persons = get_posts( array(
        'post_type'      => 'hlraiz_person',
        'post_status'    => 'publish',
        'posts_per_page' => -1,
        'no_found_rows'  => true,
    ) );
    foreach ( $persons as $p ) {
        if ( isset( $taken[ $p->ID ] ) ) {
            continue;
        }
        $title = hlraiz_normalize_name( $p->post_title );
        if ( isset( $forms[ $title ] ) ) {
            $scored[] = array( $forms[ $title ], $p );
        }
    }
    usort( $scored, function ( $a, $b ) {
        return $b[0] - $a[0];
    } );
    return array_slice( wp_list_pluck( $scored, 1 ), 0, 5 );
}

/**
 * Comptes non liés dont le nom correspond à la fiche, meilleurs d'abord.
 *
 * @return WP_User[]
 */
function hlraiz_suggest_users_for_person( $post ) {
    $title  = hlraiz_normalize_name( $post->post_title );
    $linked = hlraiz_get_user_person_map();
    $scored = array();
    if ( '' === $title ) {
        return array();
    }
    foreach ( get_users( array( 'orderby' => 'display_name' ) ) as $u ) {
        if ( isset( $linked[ $u->ID ] ) ) {
            continue;
        }
        $forms = hlraiz_user_name_forms( $u );
        if ( isset( $forms[ $title ] ) ) {
            $scored[] = array( $forms[ $title ], $u );
        }
    }
    usort( $scored, function ( $a, $b ) {
        return $b[0] - $a[0];
    } );
    return array_slice( wp_list_pluck( $scored, 1 ), 0, 5 );
}

/**
 * Petits boutons de suggestion qui remplissent la liste déroulante associée.
 */
function hlraiz_render_suggestions( $select_id, $items ) {
    if ( ! $items ) {
        return;
    }
    echo '<p class="hlraiz-suggestions" style="margin:.5em 0 0;">' . esc_html__( 'Suggestion:', 'hastalaraiz' ) . ' ';
    $buttons = array();
    foreach ( $items as $value => $label ) {
        $buttons[] = sprintf(
            '<button type="button" class="button button-small" onclick="document.getElementById(\'%1$s\').value=\'%2$s\'">%3$s</button>',
            esc_attr( $select_id ),
            esc_attr( (string) $value ),
            esc_html( $label )
        );
    }
    echo implode( ' ', $buttons ); // phpcs:ignore WordPress.Security.EscapeOutput -- échappé ci-dessus.
    echo '</p>';
}

// -----------------------------------------------------------------------------
// Fiche individu : boîte « Compte associé »
// -----------------------------------------------------------------------------

function hlraiz_register_user_link_metabox() {
    if ( ! hlraiz_can_link_users() ) {
        return;
    }
    add_meta_box(
        'hlraiz_person_user_link',
        __( 'Linked account', 'hastalaraiz' ),
        'hlraiz_user_link_metabox_callback',
        'hlraiz_person',
        'side',
        'default'
    );
}
add_action( 'add_meta_boxes', 'hlraiz_register_user_link_metabox' );

function hlraiz_user_link_metabox_callback( $post ) {
    $current = hlraiz_get_user_id_for_person( $post->ID );
    $linked  = hlraiz_get_user_person_map();
    wp_nonce_field( 'hlraiz_user_link_person', 'hlraiz_user_link_nonce' );
    ?>
    <p><label for="hlraiz_linked_user"><?php esc_html_e( 'Site member who is this person:', 'hastalaraiz' ); ?></label></p>
    <select name="hlraiz_linked_user" id="hlraiz_linked_user" style="width:100%;">
        <option value="0"><?php esc_html_e( '— None —', 'hastalaraiz' ); ?></option>
        <?php foreach ( get_users( array( 'orderby' => 'display_name' ) ) as $u ) : ?>
            <?php
            $note = '';
            if ( isset( $linked[ $u->ID ] ) && (int) $linked[ $u->ID ]->ID !== (int) $post->ID ) {
                /* translators: %s: name of the person already linked. */
                $note = ' ' . sprintf( __( '(already linked to “%s”)', 'hastalaraiz' ), $linked[ $u->ID ]->post_title );
            }
            ?>
            <option value="<?php echo esc_attr( $u->ID ); ?>" <?php selected( $current, $u->ID ); ?>>
                <?php echo esc_html( $u->display_name . ' — ' . $u->user_login . $note ); ?>
            </option>
        <?php endforeach; ?>
    </select>
    <?php
    if ( ! $current ) {
        $items = array();
        foreach ( hlraiz_suggest_users_for_person( $post ) as $u ) {
            $items[ $u->ID ] = $u->display_name;
        }
        hlraiz_render_suggestions( 'hlraiz_linked_user', $items );
    }
    echo '<p class="description">' . esc_html__( 'This member will see their card highlighted in the tree.', 'hastalaraiz' ) . '</p>';
}

function hlraiz_save_user_link_metabox( $post_id ) {
    if ( ! isset( $_POST['hlraiz_user_link_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['hlraiz_user_link_nonce'] ) ), 'hlraiz_user_link_person' ) ) {
        return;
    }
    if ( ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) || wp_is_post_revision( $post_id ) ) {
        return;
    }
    if ( ! hlraiz_can_link_users() || ! current_user_can( 'edit_post', $post_id ) ) {
        return;
    }
    $user_id = isset( $_POST['hlraiz_linked_user'] ) ? absint( $_POST['hlraiz_linked_user'] ) : 0;
    if ( $user_id && ! get_userdata( $user_id ) ) {
        return;
    }
    if ( $user_id ) {
        hlraiz_link_user_to_person( $user_id, $post_id );
    } else {
        delete_post_meta( $post_id, HLRAIZ_USER_META );
    }
}
add_action( 'save_post_hlraiz_person', 'hlraiz_save_user_link_metabox', 20 );

// -----------------------------------------------------------------------------
// Profil utilisateur : champ « Individu dans l'arbre »
// -----------------------------------------------------------------------------

function hlraiz_user_profile_field( $user ) {
    if ( ! hlraiz_can_link_users() ) {
        return;
    }
    $current = hlraiz_get_person_id_for_user( $user->ID );
    $persons = get_posts( array(
        'post_type'      => 'hlraiz_person',
        'post_status'    => 'publish',
        'posts_per_page' => -1,
        'orderby'        => 'title',
        'order'          => 'ASC',
        'no_found_rows'  => true,
    ) );
    $map   = hlraiz_get_user_person_map();
    $taken = array();
    foreach ( $map as $uid => $p ) {
        $taken[ $p->ID ] = $uid;
    }
    wp_nonce_field( 'hlraiz_user_link_profile', 'hlraiz_user_link_profile_nonce' );
    ?>
    <h2><?php esc_html_e( 'Family tree', 'hastalaraiz' ); ?></h2>
    <table class="form-table" role="presentation">
        <tr>
            <th><label for="hlraiz_linked_person"><?php esc_html_e( 'Person in the tree', 'hastalaraiz' ); ?></label></th>
            <td>
                <select name="hlraiz_linked_person" id="hlraiz_linked_person">
                    <option value="0"><?php esc_html_e( '— None —', 'hastalaraiz' ); ?></option>
                    <?php foreach ( $persons as $p ) : ?>
                        <?php
                        $note = '';
                        if ( isset( $taken[ $p->ID ] ) && (int) $taken[ $p->ID ] !== (int) $user->ID ) {
                            $other = get_userdata( $taken[ $p->ID ] );
                            /* translators: %s: display name of the member already linked. */
                            $note  = $other ? ' ' . sprintf( __( '(already linked to %s)', 'hastalaraiz' ), $other->display_name ) : '';
                        }
                        ?>
                        <option value="<?php echo esc_attr( $p->ID ); ?>" <?php selected( $current, $p->ID ); ?>><?php echo esc_html( $p->post_title . $note ); ?></option>
                    <?php endforeach; ?>
                </select>
                <?php
                if ( ! $current ) {
                    $items = array();
                    foreach ( hlraiz_suggest_persons_for_user( $user ) as $p ) {
                        $items[ $p->ID ] = $p->post_title;
                    }
                    hlraiz_render_suggestions( 'hlraiz_linked_person', $items );
                }
                ?>
                <p class="description"><?php esc_html_e( 'This person’s card will be highlighted for this member (“That’s you!”).', 'hastalaraiz' ); ?></p>
            </td>
        </tr>
    </table>
    <?php
}
add_action( 'show_user_profile', 'hlraiz_user_profile_field' );
add_action( 'edit_user_profile', 'hlraiz_user_profile_field' );

function hlraiz_save_user_profile_field( $user_id ) {
    if ( ! isset( $_POST['hlraiz_user_link_profile_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['hlraiz_user_link_profile_nonce'] ) ), 'hlraiz_user_link_profile' ) ) {
        return;
    }
    if ( ! hlraiz_can_link_users() || ! current_user_can( 'edit_user', $user_id ) ) {
        return;
    }
    $person_id = isset( $_POST['hlraiz_linked_person'] ) ? absint( $_POST['hlraiz_linked_person'] ) : 0;
    if ( $person_id && 'hlraiz_person' !== get_post_type( $person_id ) ) {
        return;
    }
    hlraiz_link_user_to_person( $user_id, $person_id );
}
add_action( 'personal_options_update', 'hlraiz_save_user_profile_field' );
add_action( 'edit_user_profile_update', 'hlraiz_save_user_profile_field' );

// -----------------------------------------------------------------------------
// Liste des utilisateurs : colonne « Arbre »
// -----------------------------------------------------------------------------

function hlraiz_users_columns( $columns ) {
    if ( hlraiz_can_link_users() ) {
        $columns['hlraiz_person'] = __( 'Tree', 'hastalaraiz' );
    }
    return $columns;
}
add_filter( 'manage_users_columns', 'hlraiz_users_columns' );

function hlraiz_users_column_content( $output, $column, $user_id ) {
    if ( 'hlraiz_person' !== $column ) {
        return $output;
    }
    $map = hlraiz_get_user_person_map();
    if ( isset( $map[ $user_id ] ) ) {
        $p = $map[ $user_id ];
        return '<a href="' . esc_url( get_edit_post_link( $p->ID ) ) . '">' . esc_html( $p->post_title ) . '</a>';
    }
    $user = get_userdata( $user_id );
    $sugg = $user ? hlraiz_suggest_persons_for_user( $user ) : array();
    if ( $sugg ) {
        return '<span style="color:#996800;">' . esc_html( sprintf( /* translators: %s: suggested person name. */ __( 'Link to %s?', 'hastalaraiz' ), $sugg[0]->post_title ) ) . '</span>';
    }
    return '<span aria-hidden="true">—</span>';
}
add_filter( 'manage_users_custom_column', 'hlraiz_users_column_content', 10, 3 );

// -----------------------------------------------------------------------------
// Nettoyage : suppression d'un compte
// -----------------------------------------------------------------------------

function hlraiz_unlink_deleted_user( $user_id ) {
    hlraiz_link_user_to_person( $user_id, 0 );
}
add_action( 'deleted_user', 'hlraiz_unlink_deleted_user' );
