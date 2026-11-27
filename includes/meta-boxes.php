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
    $birth_date   = get_post_meta( $post->ID, '_hlraiz_birth_date', true );
    $death_date   = get_post_meta( $post->ID, '_hlraiz_death_date', true );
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
        <label for="hlraiz_birth_date"><strong><?php esc_html_e( 'Date of birth:', 'hastalaraiz' ); ?></strong></label><br>
        <input type="date" id="hlraiz_birth_date" name="hlraiz_birth_date" value="<?php echo esc_attr( $birth_date ); ?>" style="width: 100%; max-width: 250px;">
    </p>
    <p>
        <label for="hlraiz_death_date"><strong><?php esc_html_e( 'Date of death:', 'hastalaraiz' ); ?></strong></label><br>
        <input type="date" id="hlraiz_death_date" name="hlraiz_death_date" value="<?php echo esc_attr( $death_date ); ?>" style="width: 100%; max-width: 250px;">
    </p>
    <?php
}

function hlraiz_save_person_metabox( $post_id ) {
    if ( ! isset( $_POST['hlraiz_person_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['hlraiz_person_nonce'] ) ), 'hlraiz_save_person_meta' ) ) return;
    if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) return;
    if ( ! current_user_can( 'edit_post', $post_id ) ) return;

    if ( isset( $_POST['hlraiz_birth_date'] ) ) {
        update_post_meta( $post_id, '_hlraiz_birth_date', sanitize_text_field( wp_unslash( $_POST['hlraiz_birth_date'] ) ) );
    }
    if ( isset( $_POST['hlraiz_death_date'] ) ) {
        update_post_meta( $post_id, '_hlraiz_death_date', sanitize_text_field( wp_unslash( $_POST['hlraiz_death_date'] ) ) );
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