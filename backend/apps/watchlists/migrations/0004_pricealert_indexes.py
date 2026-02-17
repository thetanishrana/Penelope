from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("watchlists", "0003_watchlistitem_added_price"),
    ]

    operations = [
        migrations.AddIndex(
            model_name="pricealert",
            index=models.Index(fields=["user", "-created_at"], name="watchlists__user_id_created_idx"),
        ),
        migrations.AddIndex(
            model_name="pricealert",
            index=models.Index(fields=["user", "is_read"], name="watchlists__user_id_is_read_idx"),
        ),
    ]
