<?php
/**
 * Enregistrement et gestion des Meta Boxes (Individus et Familles).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

// -----------------------------------------------------------------------------
// 1. META BOX POUR LES INDIVIDUS (hlraiz_person)
// -----------------------------------------------------------------------------

function hlraiz_register_person_metaboxes() {
    add_meta_box(
        'hlraiz_person_details',
        __( 'Person details', 'hastalaraiz' ),
        'hlraiz_person_metabox_callback',
        'hlraiz_person',
        'normal',
        'high'
    );
}
add_action( 'add_meta_boxes', 'hlraiz_register_person_metaboxes' );

function hlraiz_admin_person_scripts( $hook ) {
    global $post_type;
    if ( in_array( $hook, array( 'post.php', 'post-new.php' ) ) && 'hlraiz_person' === $post_type ) {
        wp_enqueue_media();
        wp_enqueue_script(
            'hlraiz-admin-person-photo',
            plugin_dir_url( dirname( __FILE__ ) ) . 'assets/js/admin-person-photo.js',
            array( 'jquery', 'wp-i18n' ),
            filemtime( plugin_dir_path( dirname( __FILE__ ) ) . 'assets/js/admin-person-photo.js' ),
            true
        );
        wp_set_script_translations( 'hlraiz-admin-person-photo', 'hastalaraiz', plugin_dir_path( dirname( __FILE__ ) ) . 'languages' );
    }
}
add_action( 'admin_enqueue_scripts', 'hlraiz_admin_person_scripts' );

function hlraiz_person_metabox_callback( $post ) {
    $gender       = (string) get_post_meta( $post->ID, '_hlraiz_gender', true );
    $friend_of    = (int) get_post_meta( $post->ID, '_hlraiz_friend_of', true );
    $thumbnail_id = get_post_thumbnail_id( $post->ID );
    $image_url    = $thumbnail_id ? wp_get_attachment_image_url( $thumbnail_id, 'thumbnail' ) : '';

    wp_nonce_field( 'hlraiz_save_person_meta', 'hlraiz_person_nonce' );
    ?>
    <div style="margin-bottom: 20px;">
        <label><strong><?php esc_html_e( 'Photo:', 'hastalaraiz' ); ?></strong></label>
        <div style="margin-top: 8px; display: flex; align-items: center; gap: 16px;">
            <div id="hlraiz_photo_preview" style="width: 72px; height: 72px; border-radius: 8px; border: 2px dashed #ccd0d4; display: flex; align-items: center; justify-content: center; overflow: hidden; background: #f6f7f7;">
                <?php if ( $image_url ) : ?>
                    <img src="<?php echo esc_url( $image_url ); ?>" alt="<?php esc_attr_e( 'Photo', 'hastalaraiz' ); ?>" style="width: 100%; height: 100%; object-fit: cover;">
                <?php else : ?>
                    <span class="dashicons dashicons-format-image" style="font-size: 28px; width: 28px; height: 28px; color: #a7aaad;"></span>
                <?php endif; ?>
            </div>
            <div>
                <input type="hidden" name="hlraiz_photo_id" id="hlraiz_photo_id" value="<?php echo esc_attr( $thumbnail_id ? $thumbnail_id : '' ); ?>">
                <button type="button" class="button" id="hlraiz_upload_photo_btn"><?php echo $image_url ? esc_html__( 'Change photo', 'hastalaraiz' ) : esc_html__( 'Add photo', 'hastalaraiz' ); ?></button>
                <button type="button" class="button-link-delete" id="hlraiz_remove_photo_btn" style="<?php echo $image_url ? 'margin-left: 10px;' : 'display:none; margin-left: 10px;'; ?>"><?php esc_html_e( 'Remove', 'hastalaraiz' ); ?></button>
                <p class="description" style="margin-top: 4px;"><?php esc_html_e( 'This photo appears as a thumbnail next to the name in the family tree.', 'hastalaraiz' ); ?></p>
            </div>
        </div>
    </div>


    <p>
        <label for="hlraiz_gender"><strong><?php esc_html_e( 'Sex:', 'hastalaraiz' ); ?></strong></label><br>
        <select id="hlraiz_gender" name="hlraiz_gender">
            <?php foreach ( hlraiz_gender_options() as $value => $label ) : ?>
                <option value="<?php echo esc_attr( $value ); ?>" <?php selected( $gender, $value ); ?>><?php echo esc_html( $label ); ?></option>
            <?php endforeach; ?>
        </select>
        <span class="description"><?php esc_html_e( 'Optional. Used to write “Born” correctly and to show the family relationship (“Aunt”, “Grandpa”…) on the cards; without it, no relationship is shown.', 'hastalaraiz' ); ?></span>
    </p>
    <p>
        <label for="hlraiz_friend_of"><strong><?php esc_html_e( 'Friend of:', 'hastalaraiz' ); ?></strong></label><br>
        <select id="hlraiz_friend_of" name="hlraiz_friend_of" style="width: 100%; max-width: 400px;">
            <option value="0"><?php esc_html_e( '— None —', 'hastalaraiz' ); ?></option>
            <?php foreach ( get_posts( array( 'post_type' => 'hlraiz_person', 'posts_per_page' => -1, 'orderby' => 'title', 'order' => 'ASC', 'exclude' => array( $post->ID ) ) ) as $other ) : ?>
                <option value="<?php echo esc_attr( $other->ID ); ?>" <?php selected( $friend_of, $other->ID ); ?>><?php echo esc_html( $other->post_title ); ?></option>
            <?php endforeach; ?>
        </select>
        <span class="description"><?php esc_html_e( 'For a friend of the family: the person they are attached to in the tree. Leave empty for family members.', 'hastalaraiz' ); ?></span>
    </p>
    <?php
    hlraiz_date_fields( 'birth', __( 'Date of birth:', 'hastalaraiz' ), $post->ID );
    hlraiz_date_fields( 'death', __( 'Date of death:', 'hastalaraiz' ), $post->ID );
    ?>
    <p class="description"><?php esc_html_e( 'Only the year is required: leave the month or the day empty when you do not know them.', 'hastalaraiz' ); ?></p>
    <?php
}

/**
 * Valeurs possibles du champ « sexe » (facultatif).
 */
function hlraiz_gender_options() {
    return array(
        ''       => __( 'Not specified', 'hastalaraiz' ),
        'female' => __( 'Female', 'hastalaraiz' ),
        'male'   => __( 'Male', 'hastalaraiz' ),
        'other'  => __( 'Other', 'hastalaraiz' ),
    );
}

/**
 * Découpe une date partielle « AAAA », « AAAA-MM » ou « AAAA-MM-JJ ».
 *
 * @return array Année, mois et jour (chaînes vides si inconnus).
 */
function hlraiz_split_date( $value ) {
    $parts = array( '', '', '' );
    if ( preg_match( '/^(\d{1,4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/', trim( (string) $value ), $m ) ) {
        $parts = array( $m[1], isset( $m[2] ) ? $m[2] : '', isset( $m[3] ) ? $m[3] : '' );
    }
    return $parts;
}

/**
 * Champs de saisie d'une date partielle : année, mois et jour facultatifs, case « environ ».
 */
function hlraiz_date_fields( $kind, $label, $post_id ) {
    global $wp_locale;
    list( $year, $month, $day ) = hlraiz_split_date( get_post_meta( $post_id, "_hlraiz_{$kind}_date", true ) );
    $approx = (bool) get_post_meta( $post_id, "_hlraiz_{$kind}_approx", true );
    ?>
    <p>
        <label for="hlraiz_<?php echo esc_attr( $kind ); ?>_year"><strong><?php echo esc_html( $label ); ?></strong></label><br>
        <input type="number" id="hlraiz_<?php echo esc_attr( $kind ); ?>_year" name="hlraiz_<?php echo esc_attr( $kind ); ?>_year" value="<?php echo esc_attr( $year ); ?>" min="1" max="2999" placeholder="<?php esc_attr_e( 'Year', 'hastalaraiz' ); ?>" style="width: 7em;">
        <select name="hlraiz_<?php echo esc_attr( $kind ); ?>_month" aria-label="<?php esc_attr_e( 'Month', 'hastalaraiz' ); ?>">
            <option value=""><?php esc_html_e( '— Month —', 'hastalaraiz' ); ?></option>
            <?php for ( $m = 1; $m <= 12; $m++ ) : ?>
                <option value="<?php echo esc_attr( $m ); ?>" <?php selected( (int) $month, $m ); ?>><?php echo esc_html( $wp_locale->get_month( $m ) ); ?></option>
            <?php endfor; ?>
        </select>
        <input type="number" name="hlraiz_<?php echo esc_attr( $kind ); ?>_day" value="<?php echo esc_attr( $day ? (int) $day : '' ); ?>" min="1" max="31" placeholder="<?php esc_attr_e( 'Day', 'hastalaraiz' ); ?>" aria-label="<?php esc_attr_e( 'Day', 'hastalaraiz' ); ?>" style="width: 5em;">
        <label style="margin-left: 8px;"><input type="checkbox" name="hlraiz_<?php echo esc_attr( $kind ); ?>_approx" value="1" <?php checked( $approx ); ?>> <?php esc_html_e( 'approximate', 'hastalaraiz' ); ?></label>
    </p>
    <?php
}

/**
 * Enregistre une date partielle sous la forme « AAAA », « AAAA-MM » ou « AAAA-MM-JJ ».
 */
function hlraiz_save_date_fields( $post_id, $kind ) {
    // phpcs:disable WordPress.Security.NonceVerification.Missing -- nonce vérifié par l'appelant.
    if ( ! isset( $_POST[ "hlraiz_{$kind}_year" ] ) ) {
        return;
    }
    $year  = absint( $_POST[ "hlraiz_{$kind}_year" ] );
    $month = isset( $_POST[ "hlraiz_{$kind}_month" ] ) ? absint( $_POST[ "hlraiz_{$kind}_month" ] ) : 0;
    $day   = isset( $_POST[ "hlraiz_{$kind}_day" ] ) ? absint( $_POST[ "hlraiz_{$kind}_day" ] ) : 0;
    $approx = ! empty( $_POST[ "hlraiz_{$kind}_approx" ] );
    // phpcs:enable

    $value = '';
    if ( $year ) {
        $value = sprintf( '%04d', $year );
        if ( $month >= 1 && $month <= 12 ) {
            $value .= sprintf( '-%02d', $month );
            if ( $day && checkdate( $month, $day, $year ) ) {
                $value .= sprintf( '-%02d', $day );
            }
        }
    }

    if ( '' === $value ) {
        delete_post_meta( $post_id, "_hlraiz_{$kind}_date" );
        delete_post_meta( $post_id, "_hlraiz_{$kind}_approx" );
        return;
    }
    update_post_meta( $post_id, "_hlraiz_{$kind}_date", $value );
    if ( $approx ) {
        update_post_meta( $post_id, "_hlraiz_{$kind}_approx", '1' );
    } else {
        delete_post_meta( $post_id, "_hlraiz_{$kind}_approx" );
    }
}

function hlraiz_save_person_metabox( $post_id ) {
    if ( ! isset( $_POST['hlraiz_person_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['hlraiz_person_nonce'] ) ), 'hlraiz_save_person_meta' ) ) return;
    if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) return;
    if ( ! current_user_can( 'edit_post', $post_id ) ) return;

    foreach ( array( 'birth', 'death' ) as $kind ) {
        hlraiz_save_date_fields( $post_id, $kind );
    }
    if ( isset( $_POST['hlraiz_friend_of'] ) ) {
        $friend_of = absint( $_POST['hlraiz_friend_of'] );
        if ( $friend_of && $friend_of !== (int) $post_id && 'hlraiz_person' === get_post_type( $friend_of ) ) {
            update_post_meta( $post_id, '_hlraiz_friend_of', $friend_of );
        } else {
            delete_post_meta( $post_id, '_hlraiz_friend_of' );
        }
    }
    if ( isset( $_POST['hlraiz_gender'] ) ) {
        $gender = sanitize_key( wp_unslash( $_POST['hlraiz_gender'] ) );
        if ( isset( hlraiz_gender_options()[ $gender ] ) && '' !== $gender ) {
            update_post_meta( $post_id, '_hlraiz_gender', $gender );
        } else {
            delete_post_meta( $post_id, '_hlraiz_gender' );
        }
    }
    if ( isset( $_POST['hlraiz_photo_id'] ) ) {
        $photo_id = intval( $_POST['hlraiz_photo_id'] );
        if ( $photo_id > 0 ) {
            set_post_thumbnail( $post_id, $photo_id );
        } else {
            delete_post_thumbnail( $post_id );
        }
    }
}
add_action( 'save_post_hlraiz_person', 'hlraiz_save_person_metabox' );


// -----------------------------------------------------------------------------
// 2. META BOX POUR LES FAMILLES (hlraiz_family)
// -----------------------------------------------------------------------------

function hlraiz_register_family_metaboxes() {
    add_meta_box(
        'hlraiz_family_details',
        __( 'Family members', 'hastalaraiz' ),
        'hlraiz_family_metabox_callback',
        'hlraiz_family',
        'normal',
        'high'
    );
}
add_action( 'add_meta_boxes', 'hlraiz_register_family_metaboxes' );

function hlraiz_family_metabox_callback( $post ) {
    wp_nonce_field( 'hlraiz_save_family_meta', 'hlraiz_family_nonce' );

    $parent_1 = get_post_meta( $post->ID, '_hlraiz_parent_1', true );
    $parent_2 = get_post_meta( $post->ID, '_hlraiz_parent_2', true );
    $children = get_post_meta( $post->ID, '_hlraiz_children', true );

    if ( ! is_array( $children ) ) {
        $children = ! empty( $children ) ? array_map( 'trim', explode( ',', $children ) ) : array();
    }

    $persons = get_posts( array(
        'post_type'      => 'hlraiz_person',
        'posts_per_page' => -1,
        'orderby'        => 'title',
        'order'          => 'ASC',
    ) );
    ?>
    <p>
        <label for="hlraiz_parent_1"><strong><?php esc_html_e( 'Parent 1:', 'hastalaraiz' ); ?></strong></label><br>
        <select name="hlraiz_parent_1" id="hlraiz_parent_1" style="width: 100%; max-width: 400px;">
            <option value="0"><?php esc_html_e( '— None —', 'hastalaraiz' ); ?></option>
            <?php foreach ( $persons as $person ) : ?>
                <option value="<?php echo esc_attr( $person->ID ); ?>" <?php selected( $parent_1, $person->ID ); ?>>
                    <?php echo esc_html( $person->post_title ); ?> (ID: <?php echo esc_html( $person->ID ); ?>)
                </option>
            <?php endforeach; ?>
        </select>
    </p>

    <p>
        <label for="hlraiz_parent_2"><strong><?php esc_html_e( 'Parent 2 (optional):', 'hastalaraiz' ); ?></strong></label><br>
        <select name="hlraiz_parent_2" id="hlraiz_parent_2" style="width: 100%; max-width: 400px;">
            <option value="0"><?php esc_html_e( '— None —', 'hastalaraiz' ); ?></option>
            <?php foreach ( $persons as $person ) : ?>
                <option value="<?php echo esc_attr( $person->ID ); ?>" <?php selected( $parent_2, $person->ID ); ?>>
                    <?php echo esc_html( $person->post_title ); ?> (ID: <?php echo esc_html( $person->ID ); ?>)
                </option>
            <?php endforeach; ?>
        </select>
    </p>

    <p>
        <label><strong><?php esc_html_e( 'Children of this union:', 'hastalaraiz' ); ?></strong></label><br>
        <span class="description" style="display:block; margin-bottom: 5px;"><?php esc_html_e( 'Check one or more children belonging to this family:', 'hastalaraiz' ); ?></span>
        <div style="max-height: 150px; overflow-y: auto; border: 1px solid #ccd0d4; padding: 10px; background: #fff; max-width: 400px;">
            <?php if ( empty( $persons ) ) : ?>
                <em><?php esc_html_e( 'No people found. Create some people first.', 'hastalaraiz' ); ?></em>
            <?php else : ?>
                <?php foreach ( $persons as $person ) : ?>
                    <label style="display: block; margin-bottom: 4px;">
                        <input type="checkbox" name="hlraiz_children[]" value="<?php echo esc_attr( $person->ID ); ?>" <?php checked( in_array( (string)$person->ID, array_map('strval', $children), true ) ); ?>>
                        <?php echo esc_html( $person->post_title ); ?> (ID: <?php echo esc_html( $person->ID ); ?>)
                    </label>
                <?php endforeach; ?>
            <?php endif; ?>
        </div>
    </p>
    <?php
}

function hlraiz_save_family_metabox( $post_id ) {
    if ( ! isset( $_POST['hlraiz_family_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['hlraiz_family_nonce'] ) ), 'hlraiz_save_family_meta' ) ) return;
    if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) return;
    if ( ! current_user_can( 'edit_post', $post_id ) ) return;

    if ( isset( $_POST['hlraiz_parent_1'] ) ) {
        update_post_meta( $post_id, '_hlraiz_parent_1', sanitize_text_field( wp_unslash( $_POST['hlraiz_parent_1'] ) ) );
    }
    if ( isset( $_POST['hlraiz_parent_2'] ) ) {
        update_post_meta( $post_id, '_hlraiz_parent_2', sanitize_text_field( wp_unslash( $_POST['hlraiz_parent_2'] ) ) );
    }
    if ( isset( $_POST['hlraiz_children'] ) && is_array( $_POST['hlraiz_children'] ) ) {
        $clean_children = array_map( 'sanitize_text_field', wp_unslash( $_POST['hlraiz_children'] ) );
        update_post_meta( $post_id, '_hlraiz_children', $clean_children );
    } else {
        update_post_meta( $post_id, '_hlraiz_children', array() );
    }
}
add_action( 'save_post_hlraiz_family', 'hlraiz_save_family_metabox' );