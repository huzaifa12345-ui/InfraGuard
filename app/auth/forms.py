"""WTForms definitions and server-side validators for authentication & account management."""

from __future__ import annotations

import re

from flask_wtf import FlaskForm
from wtforms import BooleanField, PasswordField, StringField, SubmitField
from wtforms.validators import DataRequired, Email, EqualTo, Length, Optional, ValidationError


def validate_password_strength(_form, field) -> None:
    """Enforce minimum complexity: 8+ chars with at least one letter and one digit."""
    val = field.data or ""
    if len(val) < 8 or not re.search(r"[A-Za-z]", val) or not re.search(r"\d", val):
        raise ValidationError(
            "Password must be at least 8 characters and include both a letter and a number."
        )


class LoginForm(FlaskForm):
    email = StringField(
        "Email Address",
        validators=[DataRequired(), Email(), Length(max=180)],
    )
    password = PasswordField(
        "Password",
        validators=[DataRequired(), Length(min=1, max=128)],
    )
    remember_me = BooleanField("Keep me signed in on this device")
    submit = SubmitField("Sign In")


class CitizenRegistrationForm(FlaskForm):
    full_name = StringField(
        "Full Name",
        validators=[DataRequired(), Length(min=2, max=120)],
    )
    email = StringField(
        "Email Address",
        validators=[DataRequired(), Email(), Length(max=180)],
    )
    phone = StringField(
        "Phone Number (Optional)",
        validators=[Optional(), Length(max=32)],
    )
    password = PasswordField(
        "Password",
        validators=[DataRequired(), Length(min=8, max=128), validate_password_strength],
    )
    confirm_password = PasswordField(
        "Confirm Password",
        validators=[
            DataRequired(),
            EqualTo("password", message="Passwords must match."),
        ],
    )
    submit = SubmitField("Create Citizen Account")


class ForgotPasswordForm(FlaskForm):
    email = StringField(
        "Account Email Address",
        validators=[DataRequired(), Email(), Length(max=180)],
    )
    submit = SubmitField("Request Password Reset")


class ResetPasswordForm(FlaskForm):
    password = PasswordField(
        "New Password",
        validators=[DataRequired(), Length(min=8, max=128), validate_password_strength],
    )
    confirm_password = PasswordField(
        "Confirm New Password",
        validators=[
            DataRequired(),
            EqualTo("password", message="Passwords must match."),
        ],
    )
    submit = SubmitField("Reset Password")


class ChangePasswordForm(FlaskForm):
    current_password = PasswordField(
        "Current Password",
        validators=[DataRequired(), Length(min=1, max=128)],
    )
    new_password = PasswordField(
        "New Password",
        validators=[DataRequired(), Length(min=8, max=128), validate_password_strength],
    )
    confirm_new_password = PasswordField(
        "Confirm New Password",
        validators=[
            DataRequired(),
            EqualTo("new_password", message="New passwords must match."),
        ],
    )
    submit = SubmitField("Update Password")


class ProfileForm(FlaskForm):
    full_name = StringField(
        "Full Name",
        validators=[DataRequired(), Length(min=2, max=120)],
    )
    phone = StringField(
        "Phone Number (Optional)",
        validators=[Optional(), Length(max=32)],
    )
    submit = SubmitField("Save Profile Changes")
