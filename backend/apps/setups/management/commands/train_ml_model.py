"""
Management command to train and save the ML win-rate classifier.

Usage:
    python manage.py train_ml_model
    python manage.py train_ml_model --dry-run
    python manage.py train_ml_model --min-samples 30
"""

from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Train the ML win-rate classifier on BacktestTrade outcomes."

    def add_arguments(self, parser):
        parser.add_argument(
            "--min-samples",
            type=int,
            default=None,
            help="Override ML_MIN_TRAINING_SAMPLES setting.",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            default=False,
            help="Report sample count and feature shape without training.",
        )

    def handle(self, *args, **options):
        from django.conf import settings
        from apps.setups.services.ml_scorer import MLScoringService

        if options["min_samples"] is not None:
            settings.ML_MIN_TRAINING_SAMPLES = options["min_samples"]
            self.stdout.write(
                f"Overriding ML_MIN_TRAINING_SAMPLES → {options['min_samples']}"
            )

        self.stdout.write("Starting ML model training...")
        try:
            result = MLScoringService().train_and_save(dry_run=options["dry_run"])
        except Exception as exc:
            raise CommandError(f"Training failed: {exc}") from exc

        status = result.get("status")
        if status == "skipped":
            self.stdout.write(
                self.style.WARNING(
                    f"Training skipped — only {result['count']} samples "
                    f"(need {settings.ML_MIN_TRAINING_SAMPLES})."
                )
            )
        elif status == "dry_run":
            self.stdout.write(
                self.style.SUCCESS(
                    f"Dry run complete: {result['count']} samples, "
                    f"feature_dim={result['feature_dim']}, "
                    f"positive_labels={result['positive_labels']}."
                )
            )
        elif status == "trained":
            self.stdout.write(
                self.style.SUCCESS(
                    f"Model trained on {result['count']} samples — "
                    f"accuracy={result['accuracy']}, auc={result['auc']}."
                )
            )
        else:
            self.stdout.write(str(result))
