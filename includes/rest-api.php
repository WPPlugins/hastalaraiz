<?php
/**
 * Exposition des données généalogiques via une API REST personnalisée.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function hlraiz_register_rest_routes() {
    register_rest_route( 'hlraiz/v1', '/genealogy', array(
        'methods'             => 'GET',
        'callback'            => 'hlraiz_get_genealogy_data',
        'permission_callback' => 'hlraiz_can_view_tree',
    ) );
}
add_action( 'rest_api_init', 'hlraiz_register_rest_routes' );

/**
 * Callback : Récupère tous les individus et toutes les familles pour les formater en JSON
 */
function hlraiz_get_genealogy_data() {
    $data = array(
        'persons'  => array(),
        'families' => array(),
    );

    // 1. Récupérer tous les individus (hlraiz_person)
    $persons_query = new WP_Query( array(
        'post_type'      => 'hlraiz_person',
        'posts_per_page' => -1,
        'post_status'    => 'publish',
    ) );

    // Tables de correspondance ID numérique => slug et slug => slug
    $person_id_to_slug = array();
    $known_slugs       = array();

    foreach ( $persons_query->posts as $p ) {
        $photo_url = get_the_post_thumbnail_url( $p->ID, 'thumbnail' );
        if ( ! $photo_url ) {
            $photo_url = get_the_post_thumbnail_url( $p->ID, 'full' );
        }

        $slug = ! empty( $p->post_name ) ? $p->post_name : sanitize_title( $p->post_title );
        $person_id_to_slug[ (int) $p->ID ]     = $slug;
        $person_id_to_slug[ (string) $p->ID ]  = $slug;
        $known_slugs[ $slug ]                  = $slug;

        $data['persons'][] = array(
            'id'         => $slug,
            'name'       => $p->post_title,
            'slug'       => $slug,
            'wp_id'      => (int) $p->ID,
            'birth_date' => get_post_meta( $p->ID, '_hlraiz_birth_date', true ),
            'death_date' => get_post_meta( $p->ID, '_hlraiz_death_date', true ),
            'birth_approx' => (bool) get_post_meta( $p->ID, '_hlraiz_birth_approx', true ),
            'death_approx' => (bool) get_post_meta( $p->ID, '_hlraiz_death_approx', true ),
            'gender'     => get_post_meta( $p->ID, '_hlraiz_gender', true ),
            'photo'      => $photo_url ? $photo_url : '',
            'photo_large' => (string) get_the_post_thumbnail_url( $p->ID, 'large' ),
            'bio'        => wpautop( wp_kses_post( $p->post_content ) ),
            'permalink'  => get_permalink( $p->ID ),
            'friend_of'  => (int) get_post_meta( $p->ID, '_hlraiz_friend_of', true ),
        );
    }

    // 2. Récupérer toutes les familles/unions (hlraiz_family)
    $families_query = new WP_Query( array(
        'post_type'      => 'hlraiz_family',
        'posts_per_page' => -1,
        'post_status'    => 'publish',
    ) );

    $families_data = array();

    // Helper robuste pour convertir une référence parent/enfant (ID numérique ou slug) en slug WordPress
    $resolve_person_slug = function( $val ) use ( &$person_id_to_slug, &$known_slugs ) {
        if ( null === $val || '' === $val || false === $val ) {
            return '';
        }
        $val_str = trim( (string) $val );
        if ( '' === $val_str || '0' === $val_str ) {
            return '';
        }

        // Si la valeur est un ID numérique connu
        if ( isset( $person_id_to_slug[ $val_str ] ) ) {
            return $person_id_to_slug[ $val_str ];
        }
        if ( is_numeric( $val_str ) && isset( $person_id_to_slug[ (int) $val_str ] ) ) {
            return $person_id_to_slug[ (int) $val_str ];
        }

        // Si c'est déjà un slug d'un individu chargé
        if ( isset( $known_slugs[ $val_str ] ) ) {
            return $known_slugs[ $val_str ];
        }

        // Si c'est un ID numérique non encore chargé dans $persons_query, interroger WordPress directement
        if ( is_numeric( $val_str ) ) {
            $post = get_post( (int) $val_str );
            if ( $post && 'hlraiz_person' === $post->post_type ) {
                $resolved = ! empty( $post->post_name ) ? $post->post_name : sanitize_title( $post->post_title );
                $person_id_to_slug[ (int) $val_str ]    = $resolved;
                $person_id_to_slug[ (string) $val_str ] = $resolved;
                $known_slugs[ $resolved ]               = $resolved;
                return $resolved;
            }
        }

        return $val_str;
    };

    foreach ( $families_query->posts as $fam ) {
        $parent_1 = get_post_meta( $fam->ID, '_hlraiz_parent_1', true );
        $parent_2 = get_post_meta( $fam->ID, '_hlraiz_parent_2', true );
        $children = get_post_meta( $fam->ID, '_hlraiz_children', true );

        // Désérialisation si la valeur en base est sérialisée
        if ( is_string( $children ) && is_serialized( $children ) ) {
            $children = maybe_unserialize( $children );
        }

        // Extraction de chaque identifiant enfant (gère tableau, chaîne avec virgules ou espaces, ou valeur scalaire)
        $raw_children = array();
        if ( is_array( $children ) ) {
            foreach ( $children as $c_item ) {
                if ( is_array( $c_item ) ) {
                    foreach ( $c_item as $sub_item ) {
                        $raw_children[] = $sub_item;
                    }
                } elseif ( is_string( $c_item ) && strpos( $c_item, ',' ) !== false ) {
                    foreach ( explode( ',', $c_item ) as $sub_item ) {
                        $raw_children[] = $sub_item;
                    }
                } else {
                    $raw_children[] = $c_item;
                }
            }
        } elseif ( is_string( $children ) && '' !== trim( $children ) ) {
            $parts = preg_split( '/[,|\s]+/', trim( $children ) );
            if ( is_array( $parts ) ) {
                $raw_children = $parts;
            } else {
                $raw_children = array( $children );
            }
        } elseif ( is_numeric( $children ) ) {
            $raw_children = array( $children );
        }

        $clean_children = array();
        foreach ( $raw_children as $child_val ) {
            $child_slug = $resolve_person_slug( $child_val );
            if ( '' !== $child_slug && ! in_array( $child_slug, $clean_children, true ) ) {
                $clean_children[] = $child_slug;
            }
        }

        $families_data[] = array(
            'id'       => (int) $fam->ID,
            'title'    => $fam->post_title,
            'parent_1' => $resolve_person_slug( $parent_1 ),
            'parent_2' => $resolve_person_slug( $parent_2 ),
            'children' => array_values( $clean_children ),
        );
    }

    $data['families'] = $families_data;

    // Liens d'amitié : identifiant de la fiche → slug de la personne à laquelle l'ami est rattaché.
    foreach ( $data['persons'] as &$person ) {
        $person['friend_of'] = ( $person['friend_of'] && isset( $person_id_to_slug[ $person['friend_of'] ] ) )
            ? $person_id_to_slug[ $person['friend_of'] ]
            : '';
    }
    unset( $person );

    // Fiche du membre connecté (uniquement la sienne), pour la mettre en évidence dans l'arbre.
    $data['me'] = null;
    if ( is_user_logged_in() ) {
        $me_id = hlraiz_get_person_id_for_user( get_current_user_id() );
        if ( $me_id && isset( $person_id_to_slug[ $me_id ] ) ) {
            $data['me'] = $person_id_to_slug[ $me_id ];
        }
    }

    /**
     * Filtre les données de l'arbre avant envoi (par exemple pour masquer certaines informations
     * selon le visiteur).
     *
     * @param array $data Personnes, familles et fiche du membre connecté.
     */
    $data = apply_filters( 'hlraiz_genealogy_data', $data );

    return rest_ensure_response( $data );
}