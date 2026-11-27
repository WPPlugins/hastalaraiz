jQuery(document).ready(function($){
    var __ = wp.i18n.__;
    var frame;
    $('#hlraiz_upload_photo_btn').on('click', function(e){
        e.preventDefault();
        if (frame) {
            frame.open();
            return;
        }
        frame = wp.media({
            title: __('Select or upload a photo', 'hastalaraiz'),
            button: { text: __('Use this photo', 'hastalaraiz') },
            multiple: false
        });
        frame.on('select', function(){
            var attachment = frame.state().get('selection').first().toJSON();
            var thumbUrl = (attachment.sizes && attachment.sizes.thumbnail) ? attachment.sizes.thumbnail.url : attachment.url;
            $('#hlraiz_photo_id').val(attachment.id);
            $('#hlraiz_photo_preview').html('<img src="' + thumbUrl + '" alt="Photo" style="width: 100%; height: 100%; object-fit: cover;">');
            $('#hlraiz_upload_photo_btn').text(__('Change photo', 'hastalaraiz'));
            $('#hlraiz_remove_photo_btn').show();
        });
        frame.open();
    });

    $('#hlraiz_remove_photo_btn').on('click', function(e){
        e.preventDefault();
        $('#hlraiz_photo_id').val('');
        $('#hlraiz_photo_preview').html('<span class="dashicons dashicons-format-image" style="font-size: 28px; width: 28px; height: 28px; color: #a7aaad;"></span>');
        $('#hlraiz_upload_photo_btn').text(__('Add photo', 'hastalaraiz'));
        $(this).hide();
    });
});
