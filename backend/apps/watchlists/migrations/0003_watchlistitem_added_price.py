from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("watchlists", "0002_add_price_alert_model"),
    ]

    operations = [
        migrations.AddField(
            model_name="watchlistitem",
            name="added_price",
            field=models.DecimalField(
                blank=True,
                decimal_places=4,
                help_text="Stock close price at the time this item was added.",
                max_digits=10,
                null=True,
            ),
        ),
    ]
