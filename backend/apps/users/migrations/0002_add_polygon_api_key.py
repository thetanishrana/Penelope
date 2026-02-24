from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="polygon_api_key",
            field=models.CharField(
                blank=True,
                default="",
                help_text="User's personal Polygon.io API key.",
                max_length=255,
            ),
        ),
    ]
